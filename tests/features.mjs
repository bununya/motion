import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1350, height: 900 } });
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
p.setDefaultTimeout(7000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const esc = () => p.keyboard.press("Escape");
const shot = async (name) => {
  if (process.env.SCREENSHOTS)
    await p.screenshot({ path: "/tmp/motion-" + name + ".png" });
};
try {
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:5175/");
  await p.waitForSelector(".home");
  await click("New page");
  await p.getByLabel("Page title").fill("Biology");
  await p.locator(".bn-editor").click();
  await p.keyboard.type("/newp");
  await p.getByText("Nest a new page here", { exact: true }).waitFor();
  await p.keyboard.press("Tab");
  await shot("slash");
  assert.match(await p.locator(".bn-editor").innerText(), /\/newpage/);
  await p.keyboard.press("Enter");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="Page title"]').value === "",
  );
  await p.getByLabel("Page title").fill("Cell division");
  await click("Page menu");
  await click("Edit icon");
  assert.ok((await p.locator(".emojiGrid button").count()) > 1900);
  await p.getByLabel("Search emoji").fill("microscope");
  await p.locator('.emojiGrid button[title="microscope"]').click();
  await click("Tint #9561e5");
  await shot("emoji");
  await click("Use icon");
  await p.locator(".pageIcon .emoji svg").waitFor({ state: "attached" });
  await click("Page menu");
  await p.locator(".actions").getByText("Change cover").click();
  await p.locator(".galleryGrid img").evaluateAll((imgs) =>
    Promise.all(
      imgs.map((i) => {
        i.loading = "eager";
        return i.decode();
      }),
    ),
  );
  assert.equal(await p.locator(".galleryGrid img").count(), 68);
  await shot("gallery");
  const category = p.getByLabel("School subject");
  await category.selectOption("Lab");
  assert.equal(await p.locator(".galleryGrid img").count(), 9);
  await click("Glassware Lab • Chemistry • Flasks");
  await shot("lab");
  await category.selectOption("Physics");
  assert.ok((await p.locator(".galleryGrid img").count()) >= 12);
  await click("Pendulum study Physics • Mechanics • Motion");
  await shot("physics");
  await category.selectOption("Nature");
  assert.equal(await p.locator(".galleryGrid img").count(), 17);
  await category.selectOption("Birds");
  assert.equal(await p.locator(".galleryGrid img").count(), 4);
  await click("Geese in flight Nature • Birds • Biology");
  await shot("birds");
  await click("Apply cover");
  await p.reload();
  await p.waitForSelector(".cover .artLayer");
  const geese = await p.locator(".cover .artLayer").getAttribute("style");
  assert.match(geese, /a87083\.jpg/);
  assert.match(geese, /center 32%/);
  const bigIcon = p.locator(".pageIcon");
  const toggleIcon = () => click("Toggle banner icon");
  await bigIcon.click({ button: "right" });
  await shot("toggle");
  await toggleIcon();
  await bigIcon.waitFor({ state: "hidden" });
  await p.reload();
  await p.waitForSelector(".cover");
  assert.equal(await bigIcon.count(), 0);
  await p.locator(".cover").click({ button: "right" });
  await toggleIcon();
  await bigIcon.waitFor();
  await click("Workspace settings");
  await click("Pages");
  await p.getByRole("switch", { name: "Show banner icons by default" }).click();
  assert.equal(await bigIcon.count(), 0);
  await p
    .getByRole("switch", { name: "Show banner icon on this page" })
    .click();
  await bigIcon.waitFor();
  await esc();
  await click("Page menu");
  await p.locator(".actions").getByText("Change cover").click();
  await click("Black & white");
  await p.getByLabel("School subject").selectOption("Biology");
  await p.getByText("Double helix", { exact: true }).click();
  await click("Apply cover");
  await p.waitForSelector('.cover .artLayer[style*="helix"]');
  await p.reload();
  await p.waitForSelector(".cover .artLayer");
  assert.match(
    await p.locator(".cover .artLayer").getAttribute("style"),
    /helix.*grayscale/,
  );
  await click("Page menu");
  await p.locator(".actions").getByText("Change cover").click();
  await click("Emoji");
  await p.getByLabel("Search emoji").fill("turtle");
  await p.locator('.emojiGrid button[title="turtle"]').click();
  await click("Tint #3cba78");
  await click("Apply cover");
  await p.waitForSelector(".cover .pattern");
  await shot("pattern");
  await click("Workspace settings");
  await click("Workspace icon");
  await p.getByLabel("Search emoji").fill("butterfly");
  await p.locator('.emojiGrid button[title="butterfly"]').click();
  await click("Tint #487bf9");
  await click("Use icon");
  await click("Save changes");
  await esc();
  await p.locator("footer .emoji svg").waitFor({ state: "attached" });
  await click("Workspace settings");
  await click("Delete workspace");
  const confirm = p.getByLabel("Confirm workspace name");
  await confirm.fill("Wrong");
  assert.ok(
    await p
      .getByRole("button", { name: "Delete workspace", exact: true })
      .isDisabled(),
  );
  await click("Cancel");
  await click("Delete workspace");
  await confirm.fill("My workspace");
  await p.waitForTimeout(200);
  await shot("delete");
  await click("Delete workspace");
  await p.waitForSelector(".home");
  await p.reload();
  await p.waitForSelector(".home");
  assert.equal(await p.locator(".branch").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Tab completion, nested page, searchable emoji, workspace colors, 68 covers, banner controls, pattern, reload, deletion guards and local reset passed.",
  );
} catch (e) {
  await shot("failed");
  throw e;
} finally {
  await b.close();
}
