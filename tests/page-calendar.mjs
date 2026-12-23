import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PGlite } from "@electric-sql/pglite";
import { page } from "../src/model.ts";

// Use two isolated clients, mocked identities, and the real SQL in memory.
const db = new PGlite();
const errors = [];
const browser = await chromium.launch({ channel: "chrome" });
const url = process.env.TEST_URL || "http://127.0.0.1:5175/";
const owner = crypto.randomUUID(),
  member = crypto.randomUUID();
const rpc = (id, action, args = {}) =>
  db.transaction(async (tx) => {
    await tx.exec("set local test.uid='" + id + "'");
    return (
      await tx.query("select public.notebook($1,$2) as data", [
        action,
        JSON.stringify(args),
      ])
    ).rows[0].data;
  });
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p, name) => button(p, name).click();
const close = (p) => p.keyboard.press("Escape");
const shot = async (p, name) => {
  if (process.env.SCREENSHOTS)
    await p.screenshot({ path: "/tmp/motion-" + name + ".png" });
};
async function client(id, space) {
  const p = await browser.newPage({ viewport: { width: 1360, height: 880 } });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.origin === new URL(url).origin) return route.continue();
    if (!u.pathname.endsWith("/rpc/notebook")) return route.abort();
    const { action, args } = route.request().postDataJSON();
    const result = await rpc(id, action, args);
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(result),
    });
  });
  await p.addInitScript(() => {
    localStorage.setItem("server", "https://motion.invalid");
    localStorage.setItem("publicKey", "local-test");
  });
  await p.goto(url);
  await p.waitForSelector(".home");
  await p.evaluate(
    async ({ id, space }) => {
      // Use the app's existing module including the Vite hot-reload timestamp.
      const store = performance
        .getEntriesByType("resource")
        .find((e) => new URL(e.name).pathname === "/src/store.ts");
      const { app, rpc } = await import(store.name);
      app.user = id;
      const account = await rpc("account");
      app.loadAccount(account);
      await app.switchSpace(account.spaces.find((s) => s.id === space));
    },
    { id, space },
  );
  await p.locator(".branch").first().waitFor();
  return p;
}
try {
  await db.exec(
    "create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;",
  );
  await db.exec(readFileSync("supabase/schema.sql", "utf8"));
  await db.exec(
    "insert into auth.users values ('" +
      owner +
      "'),('" +
      member +
      "'); set role authenticated",
  );
  for (const [id, handle] of [
    [owner, "owner"],
    [member, "member"],
  ])
    await rpc(id, "profile", { first: "Test", last: "User", handle });
  const space = await rpc(owner, "create", {
    name: "School",
    pages: [page("Physics"), page("History")],
  });
  await rpc(owner, "invite", { space, handle: "member" });
  await assert.rejects(rpc(member, "read", { space }));
  await rpc(member, "accept", { space });
  const a = await client(owner, space),
    b = await client(member, space);
  await click(a, "Physics");
  await click(a, "Page calendar");
  await b
    .locator(".branch")
    .filter({ hasText: "Physics" })
    .first()
    .click({ button: "right" });
  await b
    .locator(".actions")
    .getByText("Page calendar", { exact: true })
    .click();
  assert.equal(
    await a.locator(".root .lucide-house,.trail .lucide-house").count(),
    0,
  );
  assert.equal(
    await b.getByText("Google Calendar", { exact: true }).count(),
    0,
  );
  await click(a, "New event");
  const date = await a.getByLabel("Date", { exact: true }).inputValue();
  await a.getByLabel("Event name").fill("Kinematics");
  await a.getByRole("textbox", { name: "Notes" }).fill("Bring a calculator.");
  await click(a, "Add event");
  await b.locator(".agenda").getByText("Kinematics").click();
  assert.equal(
    await b.getByRole("textbox", { name: "Notes" }).inputValue(),
    "Bring a calculator.",
  );
  await b.getByRole("combobox", { name: "Type" }).selectOption("Quiz");
  await b.getByLabel("Event name").fill("Velocity and acceleration");
  await shot(b, "calendar-edit");
  await click(b, "Save changes");
  await a.locator('.day .event[data-kind="Quiz"]').waitFor();
  await a.getByTitle("Add on " + date, { exact: true }).click();
  await a.getByLabel("Event name").fill("Unit 2");
  await click(a, "Add event");
  await shot(a, "calendar");
  await a.setViewportSize({ width: 615, height: 750 });
  await shot(a, "calendar-small");
  await a.setViewportSize({ width: 1360, height: 880 });
  await b.locator(".agenda").getByText("Unit 2").waitFor();
  await close(b);
  await click(b, "History");
  await click(b, "Page calendar");
  await b.waitForSelector(".pageSchedule");
  assert.equal(await b.locator(".agenda button").count(), 0);
  await close(b);
  await click(b, "Calendar");
  await b
    .locator('[role="dialog"] .event')
    .filter({ hasText: "Velocity and acceleration" })
    .first()
    .click();
  await click(b, "Delete event");
  await click(b, "Confirm delete");
  await a
    .locator('.day .event[data-kind="Quiz"]')
    .waitFor({ state: "detached" });
  const saved = (await rpc(owner, "read", { space })).pages;
  assert.equal(saved.length, 2);
  assert.deepEqual(
    saved[0].events.map((e) => e.title),
    ["Unit 2"],
  );
  assert.equal(saved[1].events, undefined);
  assert.deepEqual(errors, []);
  console.log(
    "Owner and accepted member shared, edited, and removed events. Page isolation and calendar overview passed.",
  );
} finally {
  await browser.close();
  await db.close();
}
