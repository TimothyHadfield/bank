// Expert in online rooms, headless on the Firebase emulators (made-up players, nothing real). Run from ../_online:
//   firebase emulators:exec --only firestore,auth --project th-board-games "node <bank>/tests/expert-online.mjs [shots dir]"
// 1. One person, one computer: a whole game, a reload in mid-round.  2. Two people with Expert saved: two people play.
// 3. Two people and a computer: the guest's page never holds the sealed choice, and sees no computer bank a pot it can still bank.
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const { serve, player, closeAll, warm, errs } = await import(pathToFileURL(join(process.cwd(), "test/pair.mjs")).href);
const shots = process.argv[2]; if (shots) mkdirSync(shots, { recursive: true });
const site = serve({ bank: fileURLToPath(new URL("..", import.meta.url)) }, 4391), url = site.url("bank");
let bad = 0;
const check = (ok, t) => { console.log((ok ? "PASS " : "FAIL ") + t); if (!ok) bad++; };
const set = (o) => ({ "bank:settings": JSON.stringify(Object.assign({ mode: "online", rounds: 5, speed: "fast", computers: 1, level: "exact" }, o)) });
const ready = async (p, name) => { await p.goto(url); await p.waitForSelector("#oname"); await p.evaluate(() => { COACH.closeOffer(); document.querySelectorAll(".coach-offer").forEach((e) => e.remove()); }); await p.fill("#oname", name); };
const create = async (p, name) => { await ready(p, name); await p.click("[data-act=create]"); await p.waitForSelector(".code-big"); return (await p.textContent(".code-big")).trim(); };
const table = (p) => p.waitForFunction(() => window.BankApp && BankApp.G && BankApp.G.mode === "online" && document.querySelector("#seats"));
const look = (p) => p.evaluate(() => { const G = BankApp.G, s = G.s, q = (x) => !!document.querySelector(x + ":not(:disabled)"), me = G.here[0];
  return { over: s.over, busy: BankApp.busy, round: s.round, rid: s.rid, roll: s.roll, pot: s.pot, sc: s.scores, levels: s.levels, kinds: s.kinds, out: s.banked[me], can: q("[data-act=bank]"), my: q("[data-act=roll]"),
    secret: "seal" in s || "salt" in s, early: !s.banked[me] && s.pot > 0 && s.banked.some((b, i) => b && s.kinds[i] === "computer" && s.gains[i] === s.pot) }; });
/** Plays the room to its end: every person banks at a pot of their own; counts what a page should never hold. */
async function whole(pages, targets, reloadHost) {
  const t0 = Date.now(), seen = { secret: 0, early: 0, looks: 0, reloaded: 0, compBanks: 0 }; let s;
  while (Date.now() - t0 < 300000) {
    for (const [i, p] of pages.entries()) {
      s = await look(p); if (s.over) return { ...seen, s };
      seen.looks++; seen.secret += s.secret; seen.early += s.early;
      if (s.busy) continue;
      if (reloadHost && !seen.reloaded && s.round > 1 && s.roll >= 3) { await p.reload(); await table(p); const r = await look(p); seen.reloaded = r.levels.includes("exact") && r.round >= s.round ? 1 : -1; continue; }
      if (s.can && !s.out && s.pot >= targets[i]) await p.click("[data-act=bank]", { timeout: 1500 }).catch(() => {});
      else if (s.my) await p.click("[data-act=roll]", { timeout: 1500 }).catch(() => {});
    }
    await pages[0].waitForTimeout(80);
  }
  return { ...seen, s };
}
await warm();
try {
  const A = await player("Ann", { local: set({}) });
  await create(A, "Ann"); await A.click("[data-act=ostart]"); await table(A);
  let s = await look(A);
  check(s.levels[1] === "exact" && s.kinds.join() === "human,computer", `1 and 1: the computer is Expert (${s.kinds} ${s.levels})`);
  let r = await whole([A], [110], true);
  check(r.s.over, `1 and 1: whole game played online (${r.s.sc})`);
  check(r.reloaded === 1, "1 and 1: the host reloads in mid-round, the computer is still Expert");
  check(!r.secret && !r.early, `1 and 1: nothing seen early in ${r.looks} looks`);
  const H = await player("Hal", { local: set({}) }), G = await player("Gus", { local: set({ level: "easy" }) });
  let code = await create(H, "Hal"); await ready(G, "Gus"); await G.fill("#ocode", code); await G.click("[data-act=join]");
  await H.waitForFunction(() => /Gus/.test(document.querySelector(".lobby-seats").textContent)); await H.click("[data-act=ostart]"); await Promise.all([table(H), table(G)]);
  s = await look(G); check(s.kinds.join() === "human,human", "two people with Expert saved: two people play");
  const T = await player("Tess", { local: set({ computers: 2 }) }), U = await player("Uma", { local: set({ level: "easy" }) });
  code = await create(T, "Tess"); await ready(U, "Uma"); await U.fill("#ocode", code); await U.click("[data-act=join]");
  await T.waitForFunction(() => /Uma/.test(document.querySelector(".lobby-seats").textContent)); await T.click("[data-act=ostart]"); await Promise.all([table(T), table(U)]);
  s = await look(U); check(s.kinds.filter((k) => k === "computer").length === 1 && s.levels.join() === "exact,exact,exact", `two people and a computer: it is Expert (${s.kinds} ${s.levels})`);
  r = await whole([T, U], [90, 160], false);
  check(r.s.over && !r.secret && !r.early, `two people and a computer: whole game (${r.s.sc}), nothing secret or early in ${r.looks} looks on both pages`);
  if (shots) await U.screenshot({ path: join(shots, "online-3.png") });
} catch (e) { console.log(String(e.stack || e).slice(0, 900)); bad++; }
check(!errs.length, `no page errors ${errs.join(" | ").slice(0, 400)}`);
await closeAll(); site.close();
console.log(bad ? bad + " FAILED" : "ALL PASS"); process.exit(bad ? 1 : 0);
