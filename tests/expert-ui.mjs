// The Expert level through the real buttons, headless: phone (WebKit 393x659) and laptop (Chromium 1280x800).
//   node tests/expert-ui.mjs [url] [--shots dir] [--only phone|laptop] [--no-games]      (no url: serves this folder itself)
// Offered at every table size; whole games against 1 and 3 Experts with both roll-pace settings and a reload in mid-round;
// while you can still bank a pot, the page never shows that a computer has banked it; both orders of messages are readable.
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join, extname } from "node:path";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
const pw = createRequire(join(homedir(), ".claude/tools/") + "x.js")("playwright");

const args = process.argv.slice(2), shots = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
let url = args.find((a) => a.startsWith("http")), server = null;
if (!url) {
  const ROOT = fileURLToPath(new URL("..", import.meta.url));
  const T = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
  server = createServer(async (q, r) => {
    let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    try { const d = await readFile(join(ROOT, p)); r.writeHead(200, { "Content-Type": T[extname(p)] || "application/octet-stream" }); r.end(d); } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  url = `http://127.0.0.1:${server.address().port}/`;
}
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) failed++; };
const noOffer = (p) => p.evaluate(() => { if (window.COACH && COACH.closeOffer) COACH.closeOffer(); document.querySelectorAll(".coach-offer").forEach((e) => e.remove()); });
const levels = (p) => p.$$eval("[data-level]", (e) => e.map((x) => x.textContent + (x.getAttribute("aria-pressed") === "true" ? "*" : "")).join(" "));
const fits = (p) => p.evaluate(() => { const d = document.scrollingElement; return d.scrollWidth <= innerWidth && d.scrollHeight <= innerHeight + 1; });

for (const [label, engine, vp] of [["phone", "webkit", { width: 393, height: 659 }], ["laptop", "chromium", { width: 1280, height: 800 }]].filter(([l]) => !args.includes("--only") || args.includes(l))) {
  const browser = await pw[engine].launch();
  const open = async (settings) => {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: vp.width < 900 });
    await ctx.addInitScript((s) => {
      if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem("bank:settings", JSON.stringify(s)); }
      // every message shown on the felt with its time, and every early sight of a computer's bank
      window.__msgs = []; window.__early = []; window.__looks = 0;
      new MutationObserver(() => {
        const m = document.querySelector("#msg"), t = m && m.textContent; if (t && (!__msgs.length || __msgs[__msgs.length - 1][0] !== t)) __msgs.push([t, performance.now()]);
        const B = window.BankApp, s = B && B.G && B.G.s;
        if (!s || !s.seal || B.busy) return;
        __looks++;
        for (const i of s.seal) { const e = document.querySelector(`.seat[data-seat="${i}"]`); if (e && e.classList.contains("banked")) __early.push([s.round, s.rid, i]); }
      }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
    }, settings);
    const p = await ctx.newPage(); p.errors = [];
    p.on("pageerror", (e) => p.errors.push(String(e)));
    p.on("console", (m) => { if (m.type() === "error") p.errors.push(m.text()); });
    await p.goto(url, { waitUntil: "load" }); await p.waitForSelector("[data-act=start]"); await noOffer(p);
    return p;
  };
  const shot = (p, name) => (shots ? p.screenshot({ path: join(shots, `${label}-${name}.png`) }) : 0);

  // ---- where it is offered
  let p = await open({ computers: 3, level: "medium", speed: "fast" });
  check(await levels(p) === "Easy Medium* Hard Expert", `${label}: 1 person, 3 computers: offered, Medium still chosen (${await levels(p)})`);
  await p.click("[data-level=exact]");
  check(await levels(p) === "Easy Medium Hard Expert*" && await fits(p), `${label}: chosen, page doesn't scroll`);
  await shot(p, "1-setup");
  await p.click("[data-q=levels]"); await p.waitForTimeout(200);
  check(/before it can know whether you bank/.test(await p.textContent(".pop")), `${label}: the ? says it chooses blind`);
  await shot(p, "2-help"); await p.click("h1");
  await p.reload({ waitUntil: "load" }); await p.waitForSelector("[data-level]"); await noOffer(p);
  check(/Expert\*/.test(await levels(p)), `${label}: remembered after a reload`);
  for (let i = 0; i < 4; i++) { await p.click('[data-step=computers][data-d="1"]'); if (!/Expert\*/.test(await levels(p))) check(false, `${label}: lost at ${i + 5} players`); }
  for (let i = 0; i < 6; i++) { await p.click('[data-step=computers][data-d="-1"]'); if (!/Expert\*/.test(await levels(p))) check(false, `${label}: lost going down`); }
  check(/Expert\*/.test(await levels(p)), `${label}: stays chosen from 8 players down to 2`);
  await p.click("[data-mode=friends]");
  check(/Expert\*/.test(await levels(p)), `${label}: pass & play: offered too`);
  await p.click("[data-act=rules]"); await p.waitForTimeout(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === "App"); if (b) b.click(); }); await p.waitForTimeout(300);
  check(await p.getByText("once you have tapped Bank or Roll").isVisible(), `${label}: the rules say when its choice shows`);
  await shot(p, "3-rules");
  check(!p.errors.length, `${label}: setup, no errors ${p.errors.join(" | ")}`); await p.context().close();

  // ---- whole games
  for (const [pace, computers] of args.includes("--no-games") ? [] : [["wait", 1], ["auto", 3]]) {
    const tag = `${label} ${pace} ${computers + 1}p`;
    p = await open({ computers, level: "exact", speed: "fast", rounds: 5, pace });
    await p.click("[data-act=start]"); await p.waitForSelector("#seats");
    check((await p.$$eval(".seat .lv", (e) => e.map((x) => x.textContent).join())) === Array(computers).fill("Ex").join(), `${tag}: seat badges Ex`);
    let reload = 0, sealed = 0; const t0 = Date.now(); let early = 0, looks = 0;
    const tally = async () => { const [a, b] = await p.evaluate(() => [__early.length, __looks]); early += a; looks += b; };
    while (Date.now() - t0 < 240000) {
      const s = await p.evaluate(() => { const s = BankApp.G.s, q = (x) => !!document.querySelector(x + ":not(:disabled)"); return { over: s.over, busy: BankApp.busy, round: s.round, roll: s.roll, pot: s.pot, rid: s.rid, sc: s.scores, seal: s.seal, me: s.banked[0], can: q("[data-act=bank]"), roller: q("[data-act=roll]"), skip: q("[data-act=skip]") }; });
      if (s.over) break;
      if (s.busy) { await p.waitForTimeout(40); continue; }
      if (s.seal && s.seal.length) sealed++;
      if (!reload && s.roll >= 3 && s.round > 1 && !s.me) {
        await tally(); await p.reload({ waitUntil: "load" }); await p.waitForSelector("#seats");
        const r = await p.evaluate(() => { const s = BankApp.G.s; return [s.round, s.levels[1], JSON.stringify(s.seal)].join("|"); });
        reload = r === [s.round, "exact", JSON.stringify(s.seal)].join("|") || pace === "auto" ? 1 : -1; continue;
      }
      if (s.can && s.pot >= (s.round % 2 ? 90 : 220)) await p.click("[data-act=bank]", { timeout: 800 }).catch(() => {});
      else if (s.skip) await p.click("[data-act=skip]", { timeout: 800 }).catch(() => {});
      else if (s.roller) await p.click("[data-act=roll]", { timeout: 800 }).catch(() => {});
      else await p.waitForTimeout(40);
    }
    await tally();
    const end = await p.evaluate(() => ({ over: BankApp.G.s.over, sc: BankApp.G.s.scores }));
    check(end.over, `${tag}: a whole 5-round game played (${end.sc})`);
    check(reload === 1, `${tag}: reload in mid-round brings the same table back, sealed choices included`);
    check(early === 0 && looks > 5, `${tag}: no computer's bank shown while you could still bank that pot (${looks} looks, ${sealed} sealed banks)`);
    await p.waitForSelector(".sheet-back [data-act=again]", { timeout: 15000 }); await p.waitForTimeout(300); await shot(p, `${pace}-result`);
    const rec = await p.evaluate(() => { const g = JSON.parse(localStorage["gamelog:bank"] || "{}").g || []; return g.length ? g[g.length - 1] : null; });
    check(rec && rec.l === "exact", `${tag}: saved in the stats as Expert (${rec && rec.l}, ${rec && rec.r}, rating change ${rec && rec.ed})`);
    check(!p.errors.length, `${tag}: no errors ${p.errors.join(" | ")}`);
    await p.context().close();
  }

  // ---- fixed positions: what you see at your Bank tap and at your Roll tap
  p = await open({ computers: 2, level: "exact", speed: "fast", rounds: 10, pace: "wait" });
  await p.click("[data-act=start]"); await p.waitForSelector("#seats"); await p.waitForFunction(() => !BankApp.busy);
  const put = (o) => p.evaluate((o) => { Object.assign(BankApp.G.s, o); document.querySelector("#tabs [data-tab=play]").click(); }, o);
  const at = { round: 4, roll: 6, rid: 55, pot: 150, scores: [0, 100, 90], gains: [0, 0, 0], banked: [false, false, false], roller: 0, dice: [1, 2], hist: [], seal: [1, 2] };
  const seats = () => p.$$eval(".seat .st", (e) => e.map((x) => x.textContent.trim()).join());
  await put(at); await p.waitForTimeout(200);
  check(!/\+/.test(await seats()), `${label}: two computers have banked in secret: the seats say nothing (${await seats()})`);
  await shot(p, "4-before");
  const caught = await p.evaluate(async () => { const n = __early.length, e = document.querySelector('.seat[data-seat="1"]'); e.classList.add("banked"); await new Promise((k) => setTimeout(k, 50)); e.classList.remove("banked"); return __early.length - n; });
  check(caught > 0, `${label}: planted: a seat that gives the secret away is caught by the watch used above`);
  let from = await p.evaluate(() => { const n = __msgs.length; document.querySelector("[data-act=bank]").click(); return n; });
  await p.waitForTimeout(500); await shot(p, "5-you-banked"); await p.waitForTimeout(700); await shot(p, "6-they-had-banked");
  await p.waitForFunction(() => !BankApp.busy);
  let say = (await p.evaluate((k) => __msgs.slice(k), from)).map((x) => x[0]);
  check(/^You banked 150! (Ava banked 150! )?Ben banked 150! Everyone banked. Round 4 is over.$/.test(say.filter((t) => !/rolls? first/.test(t)).join(" ")),`${label}: your bank first, then theirs (${say.join(" / ")})`);
  await put({ ...at, seal: [1] }); await p.waitForTimeout(200);
  from = await p.evaluate(() => { const n = __msgs.length, r = Math.random, q = [0.05, 0.2]; Math.random = () => (q.length ? q.shift() : r()); BankApp.localAct(0, { t: "roll" }, () => (q.length ? q.shift() : r())); Math.random = r; return n; });
  await p.waitForTimeout(300); await shot(p, "7-rolled-it-had-banked");
  check(await p.textContent("[data-act=bank] .sub") === "150", `${label}: the Bank button doesn't give the coming roll away`);
  await p.waitForFunction(() => !BankApp.busy);
  const log = await p.evaluate((k) => __msgs.slice(k), from); say = log.map((x) => x[0]);
  const now = await p.evaluate(() => { const s = BankApp.G.s; return [s.pot, s.scores[1], s.banked[1], s.gains[1]]; });
  check(say[0] === "Ava banked 150!" && /rolled 3/.test(say[1]) && log[1][1] - log[0][1] > 450, `${label}: you roll: its bank shows first, then your dice (${say.join(" / ")})`);
  check(now.join() === "153,250,true,150", `${label}: it got the old pot of 150, the new pot is 153 (${now})`);
  check(/\+150/.test(await seats()), `${label}: and its seat shows it now (${await seats()})`);
  await shot(p, "8-after");
  check(!p.errors.length, `${label}: no errors ${p.errors.join(" | ")}`);
  await browser.close();
}
if (server) server.close();
console.log(failed ? `${failed} FAILED` : "ALL PASS");
process.exit(failed ? 1 : 0);
