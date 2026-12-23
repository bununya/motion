import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  const click = (text) =>
    p.getByRole("button", { name: text, exact: true }).first().click();
  const outside = () => p.mouse.click(3, 150);
  const esc = () => p.keyboard.press("Escape");
  const title = p.getByLabel("Page title");
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:5175/");
  await p.waitForSelector(".home");
  assert.equal(await p.title(), "Motion");
  assert.equal(await p.locator(".branch").count(), 0);
  assert.equal(await p.locator(".task").count(), 0);
  await click("New page");
  await title.fill("Test parent");
  await p.waitForSelector(".bn-editor");
  await click("Page menu");
  await outside();
  assert.equal(await p.locator(".pop").count(), 0);
  await click("Settings");
  await click("Notifications");
  await outside();
  assert.equal(await p.locator(".settings").count(), 0);
  await click("Settings");
  await click("Sidebar");
  await esc();

  await click("Page menu");
  await click("Add subpage");
  await title.fill("Test page");
  await p.locator(".bn-editor").click();
  await p.keyboard.type("Draft text");
  await p.keyboard.press("Enter");
  await p.keyboard.type("/callout");
  await p.getByText("Callout", { exact: true }).first().waitFor();
  await p.keyboard.press("Enter");
  await p.keyboard.type("Tip");
  await p.waitForSelector(".callout");
  await p.waitForTimeout(200);
  await p.reload();
  await p.getByText("Draft text", { exact: true }).first().waitFor();
  assert.equal(await title.inputValue(), "Test page");
  await click("Add to favorites");
  await click("Tasks");
  await p.getByPlaceholder("Add a task").fill("My homework");
  await p.getByLabel("Due date").fill("2026-12-26");
  await click("Add");
  assert.match(
    await p
      .locator('a[title="Add to Google Calendar"]')
      .first()
      .getAttribute("href"),
    /20261226/,
  );
  await esc();
  await click("Calendar");
  assert.equal(await p.locator(".day").count(), 42);
  await esc();
  await click("New database");
  await title.fill("Assignments");
  await click("New");
  await p.locator('.peek textarea[aria-label="Page title"]').fill("Reading");
  await click("Close panel");
  await p
    .locator(".database")
    .getByText("Board", { exact: false })
    .first()
    .click();
  await p.getByText("Reading", { exact: true }).first().waitFor();
  await click("View options");
  await outside();
  await click("Page menu");
  await click("Move to Trash");
  await click("Trash");
  await click("Restore");
  await esc();
  await p.setViewportSize({ width: 580, height: 730 });
  await click("Hide sidebar");
  await click("Show sidebar");
  await click("Settings");
  await esc();
  assert.deepEqual(errors, []);
  console.log(
    "Desktop, compact layout, dismissal, editing, persistence, database, trash, tasks and calendar passed.",
  );
} finally {
  await browser.close();
}
