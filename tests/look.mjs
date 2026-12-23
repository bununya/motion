import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.on("pageerror", (e) => console.error(e.stack));
p.on("console", (m) => {
  if (m.type() === "error") console.error(m.text().slice(0, 500));
});
await p.goto("http://127.0.0.1:5175/");
await p.waitForTimeout(1800);
await p.screenshot({ path: "/tmp/motion-look.png" });
await browser.close();
