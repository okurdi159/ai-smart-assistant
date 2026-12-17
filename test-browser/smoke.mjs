import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const staticFiles = new Set(["index.html", "app.js", "styles.css", "i18n.js", "chat-utils.js", "demo.js", "favicon.svg"]);
const mime = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" };
let apiCalls = 0;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/api/chat") {
    apiCalls++;
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body);
    res.setHeader("Content-Type", "application/json");
    if (input.message === "fail") {
      res.statusCode = 429;
      return res.end(JSON.stringify({ error: "test" }));
    }
    return res.end(JSON.stringify({ reply: "سڵاو! Hello." }));
  }
  const file = path === "/" ? "index.html" : path.slice(1);
  if (!staticFiles.has(file)) { res.statusCode = 404; return res.end(); }
  try {
    res.setHeader("Content-Type", mime[file.split(".").pop()]);
    res.end(await readFile(file));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(base + "/?demo=1");
  await page.locator("#language").selectOption("ckb");
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator("#demo-examples button").first().click();
  await page.locator("#send-button").click();
  await page.getByText(/ئەمە نموونەیەکی ئامادەکراوە/).waitFor();
  assert.equal(apiCalls, 0);
  const downloadPromise = page.waitForEvent("download");
  await page.locator("#export-button").click();
  assert.equal((await downloadPromise).suggestedFilename(), "ai-smart-assistant-demo.txt");
  await page.locator("#clear-button").click();
  assert.equal(await page.locator("#export-button").isDisabled(), true);
  await page.locator("#mode-link").click();
  await page.locator("#question").fill("hello");
  await page.locator("#send-button").click();
  await page.getByText("سڵاو! Hello.").waitFor();
  assert.equal(apiCalls, 1);
  await page.locator("#question").fill("fail");
  await page.locator("#send-button").click();
  await page.getByText("Too many requests. Please wait before trying again.").waitFor();
  assert.equal(await page.locator("#question").inputValue(), "fail");
  assert.deepEqual(errors, []);
  console.log("Browser smoke test passed (local demo, RTL, export, mock live chat and error handling)");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
