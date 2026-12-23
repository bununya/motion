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
  await click("Sign in");
  await p.getByRole("button", { name: "Continue with Google" }).waitFor();
  await outside();
  await p.locator("footer button").first().click();
  await click("Rename workspace");
  await p.getByLabel("Workspace name").fill("My school");
  await p.keyboard.press("Enter");
  await p.locator("footer").getByText("My school").waitFor();
  await p.reload();
  await p.locator("footer").getByText("My school").waitFor();
  await p.locator("aside .root").click({ button: "right" });
  await click("Rename workspace");
  await esc();
  await click("New page");
  await title.fill("Test parent");
  await p.locator(".branch").first().click({ button: "right" });
  const trash = p.getByRole("button", { name: "Move to Trash" });
  assert.equal(
    await trash.evaluate((el) => getComputedStyle(el).color),
    "rgb(255, 129, 123)",
  );
  await outside();
  await p.waitForSelector(".bn-editor");
  await click("Page menu");
  await outside();
  assert.equal(await p.locator(".pop").count(), 0);
  await click("Workspace settings");
  await click("Notifications");
  await outside();
  assert.equal(await p.locator(".settings").count(), 0);
  await click("Workspace settings");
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
  for (const width of [1440, 520, 900]) {
    await p.setViewportSize({ width, height: 760 });
    const form = p.locator(".modal .taskEntry");
    assert.ok(
      await form.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          [...el.children].every((c) => c.scrollWidth <= c.clientWidth + 1),
      ),
    );
    assert.ok((await form.locator('[type="date"]').boundingBox()).width >= 145);
    assert.ok((await form.locator("button").boundingBox()).width >= 75);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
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
  const pick = p.locator(".day button[title^='Add on']").nth(15);
  const due = (await pick.getAttribute("title")).slice(7);
  await pick.click();
  assert.equal(await p.getByLabel("Due date").inputValue(), due);
  await p.getByPlaceholder("Add a task").fill("Calendar task");
  await p.keyboard.press("Enter");
  await p.locator(".day .event").getByText("Calendar task").waitFor();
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
  await click("Workspace settings");
  await esc();
  assert.deepEqual(errors, []);
  console.log(
    "Desktop, compact layout, dismissal, editing, persistence, database, trash, tasks and calendar passed.",
  );
} finally {
  await browser.close();
}
