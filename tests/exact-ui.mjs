// Headless Safari engine at 393 px: the app loads with the exact computer's files, and its decisions are timed.
// (The level through the real buttons: tests/expert-ui.mjs.)  node tests/exact-ui.mjs [screenshot.png]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
const pw = createRequire(join(homedir(), ".claude/tools/") + "x.js")("playwright");
const root = fileURLToPath(new URL("..", import.meta.url));
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const asked = [];
const srv = createServer(async (q, r) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname); asked.push(p);
  try { const b = await readFile(join(root, p === "/" ? "index.html" : p)); r.writeHead(200, { "content-type": TYPE[extname(p === "/" ? ".html" : p)] || TYPE[extname(p)] || "text/html" }); r.end(b); } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok) => srv.listen(0, ok));
const url = `http://localhost:${srv.address().port}/`;
const b = await pw.webkit.launch(), page = await b.newPage({ viewport: { width: 393, height: 659 } });
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
await page.goto(url); await page.waitForSelector("[data-level]");
console.log("levels shown:", await page.$$eval("[data-level]", (e) => e.map((x) => x.textContent).join(", ")));
console.log("page errors:", errors.length, errors.join(" | "), " exact files fetched:", asked.filter((p) => p.includes("exact")).length);
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
const t = await page.evaluate(async () => {
  const { exact } = await import("/js/exact.mjs");
  const out = {};
  for (const [name, n] of [["usual (150 behind)", 150], ["far behind (1000)", 1000], ["extreme (3000)", 3000]]) {
    const s = { n: 2, roll: 5, round: 3, opts: { rounds: 20 }, scores: [0, n], banked: [false, true], pot: 20, levels: ["exact", ""] };
    const t0 = performance.now(); for (let i = 0; i < 200; i++) exact(s, 0); out[name] = ((performance.now() - t0) / 200).toFixed(3) + " ms";
  }
  return out;
});
console.log("time per decision (this laptop, WebKit):", t);
await b.close(); srv.close();
