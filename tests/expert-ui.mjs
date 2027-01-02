// The Expert level through the real buttons, headless: phone (WebKit 393x659) and laptop (Chromium 1280x800).
//   node tests/expert-ui.mjs [url] [--shots dir] [--only phone|laptop] [--no-games]      (no url: serves this folder itself)
// Offered only with one person and one computer; a saved Expert level goes to Hard openly; whole 1v1 games with both
// roll-pace settings (you bank first, it banks first, Skip, a reload in mid-round); an answered bank shows both messages.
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
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("bank:settings") || "{}").level);

for (const [label, engine, vp] of [["phone", "webkit", { width: 393, height: 659 }], ["laptop", "chromium", { width: 1280, height: 800 }]].filter(([l]) => !args.includes("--only") || args.includes(l))) {
  const browser = await pw[engine].launch();
  const open = async (settings) => {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: vp.width < 900 });
    await ctx.addInitScript((s) => {
      if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem("bank:settings", JSON.stringify(s)); }
      // every message shown on the felt, with its time
      window.__msgs = [];
      new MutationObserver(() => { const m = document.querySelector("#msg"), t = m && m.textContent; if (t && (!__msgs.length || __msgs[__msgs.length - 1][0] !== t)) __msgs.push([t, performance.now()]); }).observe(document, { childList: true, subtree: true, characterData: true });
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
  check(await levels(p) === "Easy Medium* Hard", `${label}: 1 person, 3 computers: no Expert (${await levels(p)})`);
  for (let i = 0; i < 2; i++) await p.click('[data-step=computers][data-d="-1"]');
  check(await levels(p) === "Easy Medium* Hard Expert", `${label}: 1 and 1: offered, Medium still chosen (${await levels(p)})`);
  await p.click("[data-level=exact]");
  check(await levels(p) === "Easy Medium Hard Expert*" && await fits(p), `${label}: chosen, page doesn't scroll`);
  await shot(p, "1-setup");
  await p.click("[data-q=levels]"); await p.waitForTimeout(200);
  check(/perfect play for 2 players. It can bank right after you/.test(await p.textContent(".pop")), `${label}: the ? says what it is`);
  await shot(p, "2-help"); await p.click("h1");
  await p.reload({ waitUntil: "load" }); await p.waitForSelector("[data-level]"); await noOffer(p);
  check(/Expert\*/.test(await levels(p)), `${label}: remembered after a reload`);
  await p.click('[data-step=computers][data-d="1"]');
  check(await levels(p) === "Easy Medium Hard*" && await saved(p) === "hard", `${label}: second computer: Expert goes, Hard is lit and saved (${await levels(p)})`);
  await shot(p, "3-two-computers");
  await p.click('[data-step=computers][data-d="-1"]'); await p.click("[data-level=exact]"); await p.click("[data-mode=friends]");
  check(await levels(p) === "Easy Medium Hard*", `${label}: pass & play, 2 people: Hard (${await levels(p)})`);
  await p.click('[data-step=people][data-d="-1"]');
  check(await levels(p) === "Easy Medium Hard* Expert", `${label}: pass & play, 1 person and 1 computer: offered`);
  await p.click("[data-act=rules]"); await p.waitForTimeout(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === "App"); if (b) b.click(); }); await p.waitForTimeout(300);
  check(await p.getByText("either of you may bank right after the other").isVisible(), `${label}: the rules say either may bank right after the other`);
  await shot(p, "4-rules");
  check(!p.errors.length, `${label}: setup, no errors ${p.errors.join(" | ")}`); await p.context().close();
  p = await open({ computers: 3, level: "exact", speed: "fast" });
  check(await levels(p) === "Easy Medium Hard*", `${label}: saved Expert with 3 computers opens on Hard`);
  await p.click("[data-act=start]");
  check(await p.evaluate(() => BankApp.G.level + BankApp.G.s.levels.slice(1)) === "hardhard,hard,hard", `${label}: and plays Hard under Hard's name`); await p.context().close();

  // ---- whole games
  for (const pace of args.includes("--no-games") ? [] : ["wait", "auto"]) {
    p = await open({ computers: 1, level: "exact", speed: "fast", rounds: 10, pace });
    await p.click("[data-act=start]"); await p.waitForSelector("#seats");
    check(await p.textContent(".seat .lv") === "Ex", `${label} ${pace}: seat badge Ex`);
    const seen = { answered: 0, both: 0, itFirst: 0, skip: 0, reload: 0, lostLead: 0, apart: 1e9, second: 1e9 }, t0 = Date.now();
    let led = false, lastRound = 1;
    while (Date.now() - t0 < 240000) {
      const s = await p.evaluate(() => { const G = BankApp.G, s = G.s; return { over: s.over, busy: BankApp.busy, round: s.round, roll: s.roll, pot: s.pot, rid: s.rid, b: s.banked, sc: s.scores, can: !!document.querySelector("[data-act=bank]:not(:disabled)"), roller: !!document.querySelector("[data-act=roll]:not(:disabled)"), skip: !!document.querySelector("[data-act=skip]:not(:disabled)") }; });
      if (s.round !== lastRound || s.over) { const d = s.sc[1] - s.sc[0]; if (led && d <= 0) seen.lostLead++; led = d > 0; lastRound = s.round; }
      if (s.over) break;
      if (s.busy) { await p.waitForTimeout(40); continue; }
      if (s.b[1] && !s.b[0] && s.rid !== seen.rid1) { seen.itFirst++; seen.rid1 = s.rid; if (seen.itFirst === 1) await shot(p, `${pace}-it-banked-first`); }
      if (!seen.reload && s.roll >= 2 && s.round > 1) {                   // in mid-round: the same table comes back, still Expert
        await p.reload({ waitUntil: "load" }); await p.waitForSelector("#seats");
        const r = await p.evaluate(() => { const s = BankApp.G.s; return [s.round, s.rid, s.scores.join(), s.levels[1]].join("|"); });
        seen.reload = r === [s.round, s.rid, s.sc.join(), "exact"].join("|") ? 1 : pace === "auto" && /exact$/.test(r) ? 1 : -1;
        continue;
      }
      const mine = s.sc[0] - s.sc[1], target = s.round % 2 ? 40 : 150;    // short and long rounds: it has to lead and to chase
      if (s.can && !s.b[0] && s.pot >= target) {
        const n = await p.evaluate(() => { const n = __msgs.length; document.querySelector("[data-act=bank]:not(:disabled)")?.click(); return n; });
        await p.waitForTimeout(60);
        const r = await p.evaluate((k) => { const s = BankApp.G.s, e = s.ev.filter((x) => x.t === "bank"); return e.length === 2 ? { first: e[0].seat, pot: e[0].pot, pot2: e[1].pot } : null; }, n);
        if (r) {
          seen.answered++;
          if (seen.answered === 1) { await p.waitForTimeout(150); await shot(p, `${pace}-you-banked`); await p.waitForTimeout(700); await shot(p, `${pace}-it-answered`); }
          await p.waitForFunction(() => !BankApp.busy);
          const m = (await p.evaluate((k) => __msgs.slice(k), n));
          const you = m.findIndex(([t]) => /^You banked/.test(t)), it = m.findIndex(([t]) => /^Ava banked/.test(t));
          if (r.first === 0 && r.pot === r.pot2 && you >= 0 && it > you) { seen.both++; seen.apart = Math.min(seen.apart, m[it][1] - m[you][1]); if (m[it + 1]) seen.second = Math.min(seen.second, m[it + 1][1] - m[it][1]); }
        }
        void mine;
      } else if (s.skip) { await p.click("[data-act=skip]").then(() => seen.skip++).catch(() => {}); }
      else if (s.roller) await p.click("[data-act=roll]", { timeout: 800 }).catch(() => {});
      else await p.waitForTimeout(40);
    }
    const end = await p.evaluate(() => ({ over: BankApp.G.s.over, sc: BankApp.G.s.scores }));
    console.log(`     ${label} ${pace}: ${JSON.stringify(seen)} final ${end.sc}`);
    check(end.over, `${label} ${pace}: a whole 10-round game played`);
    check(seen.reload === 1, `${label} ${pace}: reload in mid-round brings the same table back as Expert`);
    // a game can pass without one (it may never lead when you bank); the fixed position further down always has one
    check(seen.both === seen.answered && seen.apart > 700 && seen.second > 700, `${label} ${pace}: ${seen.both}/${seen.answered} answered banks showed both messages` + (seen.answered ? `, at least ${Math.round(seen.apart)} / ${Math.round(seen.second)} ms each` : ""));
    check(!seen.lostLead, `${label} ${pace}: it never lost a lead`);
    await p.waitForSelector(".sheet-back [data-act=again]", { timeout: 15000 }); await p.waitForTimeout(300); await shot(p, `${pace}-result`);
    const rec = await p.evaluate(() => { const g = JSON.parse(localStorage["gamelog:bank"] || "{}").g || []; return g.length ? g[g.length - 1] : null; });
    check(rec && rec.l === "exact", `${label} ${pace}: saved in the stats as Expert (${rec && rec.l}, ${rec && rec.r}, rating change ${rec && rec.ed})`);
    if (pace === "wait") {
      await p.evaluate(() => document.querySelectorAll(".sheet-back").forEach((e) => e.remove()));
      await p.evaluate(() => Profile.openPanel()); await p.waitForTimeout(500); await shot(p, "5-stats");
      check(await p.getByText("Expert", { exact: false }).count() > 0, `${label}: My stats lists Expert`);
    }
    check(!p.errors.length, `${label} ${pace}: no errors ${p.errors.join(" | ")}`);
    await p.context().close();
  }
  // ---- it banks first, Skip after you bank, Play again: fixed positions, so they always happen
  p = await open({ computers: 1, level: "exact", speed: "fast", rounds: 10, pace: "wait" });
  await p.click("[data-act=start]"); await p.waitForSelector("#seats"); await p.waitForFunction(() => !BankApp.busy);
  const put = (o) => p.evaluate((o) => { Object.assign(BankApp.G.s, o); document.querySelector("#tabs [data-tab=play]").click(); }, o);
  await put({ round: 9, roll: 6, rid: 50, pot: 80, scores: [60, 0], banked: [false, false], roller: 0, dice: [1, 2] });
  const go = await p.evaluate(() => { const q = [0.05, 0.2]; BankApp.localAct(0, { t: "roll" }, () => q.shift()); return BankApp.G.s.ev.map((e) => e.t + (e.seat ?? "")).join(" "); });   // 1 + 2: the pot is 83
  await p.waitForFunction(() => !BankApp.busy);
  check(/bank1/.test(go) && await p.isVisible("[data-act=bank]:not(:disabled)"), `${label}: behind, it banks first after a roll (${go}) and you can still bank`);
  await shot(p, "6-it-first");
  await p.click("[data-act=bank]"); await p.waitForFunction(() => !BankApp.busy);
  check(await p.evaluate(() => BankApp.G.s.round) === 10, `${label}: you bank right after it, the round ends`);
  await put({ round: 4, roll: 6, rid: 55, pot: 50, scores: [0, 100], gains: [0, 0], banked: [false, false], roller: 0, dice: [1, 2], hist: [] });
  const from = await p.evaluate(() => { const n = __msgs.length; document.querySelector("[data-act=bank]").click(); return n; });
  await p.waitForTimeout(100); await p.waitForFunction(() => !BankApp.busy);
  const say = (await p.evaluate((k) => __msgs.slice(k), from)), gap = say.length > 2 ? Math.min(say[1][1] - say[0][1], say[2][1] - say[1][1]) : 0;
  check(say.slice(0, 3).map((x) => x[0]).join(" ") === "You banked 50! Ava banked 50! Everyone banked. Round 4 is over." && gap > 700, `${label}: ahead it banks right after you, both messages readable (${Math.round(gap)} ms: ${say.map((x) => x[0]).join(" / ")})`);
  await put({ round: 5, roll: 6, rid: 60, pot: 40, scores: [500, 100], gains: [0, 0], banked: [false, false], roller: 0, dice: [1, 2], hist: [] });
  // its rolls go on by themselves every moment now, so Skip is pressed in the page as soon as it can be
  const sk = await p.evaluate(async () => {
    const end = () => BankApp.G.s.round, r = Math.random; Math.random = () => 0.05;      // double ones: nobody rolls a 7 before Skip
    document.querySelector("[data-act=bank]").click(); const both = BankApp.G.s.banked.join();
    for (let i = 0; i < 400 && !document.querySelector("[data-act=skip]:not(:disabled)"); i++) await new Promise((k) => setTimeout(k, 10));
    Math.random = r; const b = document.querySelector("[data-act=skip]:not(:disabled)"), before = end(); if (b) b.click();
    return { both, was: before, now: end(), msg: document.querySelector("#msg").textContent };
  });
  await shot(p, "7-after-skip");
  check(sk.both === "true,false" && sk.was === 5 && sk.now === 6, `${label}: far behind it doesn't answer; Skip plays the round out (${JSON.stringify(sk)})`);
  await p.waitForFunction(() => !BankApp.busy);
  await put({ over: false, round: 10, roll: 6, rid: 90, pot: 50, scores: [0, 100], gains: [0, 0], banked: [false, false], roller: 0 });
  await p.click("[data-act=bank]"); await p.waitForSelector(".sheet-back [data-act=again]", { timeout: 15000 });
  await p.click("[data-act=again]"); await p.waitForSelector("#seats");
  check(await p.evaluate(() => BankApp.G.level + BankApp.G.s.levels[1] + BankApp.G.s.round) === "exactexact1", `${label}: Play again is Expert again`);
  check(!p.errors.length, `${label}: no errors ${p.errors.join(" | ")}`);
  await browser.close();
}
if (server) server.close();
console.log(failed ? `${failed} FAILED` : "ALL PASS");
process.exit(failed ? 1 : 0);
