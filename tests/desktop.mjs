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
let acct = null;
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
        return r.fulfill({
          contentType: "application/json",
          body: JSON.stringify(action === "account" ? acct : true),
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
      await button("Save profile").click();
      await button("Create workspace").waitFor();
      await p.keyboard.press("Escape");
      assert.equal(await p.getByLabel("Page title").inputValue(), "Local test");
    }
    await p
      .locator(".accountLink")
      .getByText("@test.user", { exact: false })
      .waitFor();
    if (restart) {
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
