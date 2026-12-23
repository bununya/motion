import { _electron as electron } from "playwright";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const temp = mkdtempSync(path.join(tmpdir(), "motion-login-"));
const entry = path.join(temp, "test.cjs");
writeFileSync(
  entry,
  `
const {app,shell,BrowserWindow}=require("electron");
// Delay the first navigation so the mock also covers session restore.
const load=BrowserWindow.prototype.loadFile;
BrowserWindow.prototype.loadFile=function(...args){global.begin=()=>load.apply(this,args);return this.loadURL("data:text/html,test")};
app.setPath("appData", __dirname);
app.setPath("userData", __dirname);
shell.openExternal=async url=>{
 const u=new URL(url);
 if(!u.searchParams.get("code_challenge")) throw Error("Missing PKCE challenge");
 const response=await fetch(u.searchParams.get("redirect_to")+"?code=mock");
 global.message=await response.text();
};
require(${JSON.stringify(path.resolve("desktop/main.cjs"))});
`,
);
const user = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "test@example.invalid",
  user_metadata: { full_name: "Test User" },
};
const auth = {
  user,
  access_token: "local-test-token",
  refresh_token: "local-refresh",
  token_type: "bearer",
  expires_in: 3600,
};
let acct = null,
  copied = [],
  deletionAttempts = 0;
for (const restart of [false, true]) {
  const app = await electron.launch({ args: [entry] });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("https://*.supabase.co/**", async (r) => {
      const req = r.request(),
        u = new URL(req.url());

      if (u.pathname.endsWith("/token")) {
        assert.ok(!restart && req.postDataJSON().code_verifier);
        return r.fulfill({ json: auth });
      }
      if (u.pathname.endsWith("/user")) return r.fulfill({ json: user });
      if (u.pathname.endsWith("/notebook")) {
        const { action, args } = req.postDataJSON();
        if (action === "profile")
          acct = { ...args, spaces: [], prefs: null, rev: 1 };
        const space = "00000000-0000-0000-0000-000000000002";
        let result = true;
        if (action === "account") result = acct;
        if (action === "create") {
          copied = args.pages;
          acct.spaces = [
            {
              id: space,
              name: args.name,
              icon: args.icon,
              accepted: true,
              owner: true,
              from: acct.handle,
            },
          ];
          result = space;
        }
        if (action === "read") result = { rev: 0, pages: copied };
        if (action === "delete_workspace") {
          assert.deepEqual(args, { space, confirmation: "Sync test" });
          deletionAttempts++;
          if (deletionAttempts === 1)
            return r.fulfill({
              status: 400,
              json: { message: "Test request failed" },
            });
          acct.spaces = [];
        }
        return r.fulfill({
          contentType: "application/json",
          body: JSON.stringify(result),
        });
      }
      return r.fulfill({ json: {} });
    });

    await app.evaluate(() => global.begin());
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).first();
    if (!restart) {
      await p.waitForSelector(".home");
      await button("New page").click();
      await p.getByLabel("Page title").fill("Local test");
      await button("Sign in").click();
      await button("Continue with Google").click();
      await p.getByText("Signed in as " + user.email).waitFor();
      assert.match(
        await app.evaluate(() => global.message),
        /Return to Motion/,
      );

      await p.waitForFunction(
        () =>
          document.querySelector('input[placeholder="First name"]')?.value ===
          "Test",
      );
      await p.getByRole("textbox", { name: "Bio" }).fill("Biology student");
      await p
        .locator(".profilePhoto input")
        .setInputFiles("public/covers/a16568.jpg");
      await p.locator(".profilePhoto img").waitFor();
      await button("Save profile").click();
      assert.equal(acct.bio, "Biology student");
      assert.equal(acct.shareProfile, false);
      assert.match(acct.avatar, /^data:image\/webp;base64,/);
      await button("Create workspace").waitFor();
      await p.keyboard.press("Escape");
      assert.equal(await p.getByLabel("Page title").inputValue(), "Local test");
    }
    await p
      .locator(".accountLink")
      .getByText("@test.user", { exact: false })
      .waitFor();
    if (restart) {
      await p.locator("aside .avatar").waitFor();
      await p.locator(".accountLink").click();
      assert.equal(
        await p.getByRole("textbox", { name: "Bio" }).inputValue(),
        "Biology student",
      );
      await button("Remove").click();
      await button("Save profile").click();
      await p.locator(".modal").waitFor({ state: "hidden" });
      assert.equal(acct.avatar, "");
      await button("Workspace settings").click();
      await button("Sync this workspace").click();
      await p.getByPlaceholder("Workspace name").fill("Sync test");
      assert.equal(copied.length, 0);
      await button("Sync workspace").click();
      await p.locator("footer").getByText("Sync test").waitFor();
      assert.equal(copied[0].title, "Local test");
      await button("Workspace settings").click();
      await button("Delete workspace").click();
      await p.getByLabel("Confirm workspace name").fill("Sync test");
      await button("Delete workspace").click();
      await p.getByText("Test request failed").waitFor();
      await button("Delete workspace").click();
      await p.locator("footer").getByText("My workspace").waitFor();
      assert.equal(acct.spaces.length, 0);
      assert.equal(await p.getByLabel("Page title").inputValue(), "Local test");
      await p.locator("footer button").first().click();
      await button("Log out").click();
      await button("Sign in").waitFor();
    }
    assert.deepEqual(errors, []);
  } finally {
    await app.close();
  }
}
console.log(
  "Desktop Google callback with mock provider, profile, local page, restart and logout passed.",
);
