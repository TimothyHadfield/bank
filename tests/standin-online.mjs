// People leave an online room in mid-game and computers stand in for them: whole rooms, headless on the Firebase emulators
// (made-up players, nothing real). Three people and a computer. Run from ../_online:
//   firebase emulators:exec --only firestore,auth --project th-board-games "node <bank>/tests/standin-online.mjs [level,level] [folder of another build]"
// "one" = a guest leaves.  "two" = a guest leaves, then the host (the room moves to the last person).
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { serve, player, closeAll, warm, errs } = await import(pathToFileURL(join(process.cwd(), "test/pair.mjs")).href);
const levels = (process.argv[2] || "easy,medium,hard,exact").split(","), dir = process.argv[3] || fileURLToPath(new URL("..", import.meta.url));
const site = serve({ bank: dir }, 4392), url = site.url("bank");
let bad = 0;
const check = (ok, t) => { console.log((ok ? "PASS " : "FAIL ") + t); if (!ok) bad++; };
const ready = async (p, name) => { await p.goto(url); await p.waitForSelector("#oname"); await p.evaluate(() => { COACH.closeOffer(); document.querySelectorAll(".coach-offer").forEach((e) => e.remove()); }); await p.fill("#oname", name); };
const table = (p) => p.waitForFunction(() => window.BankApp && BankApp.G && BankApp.G.mode === "online" && document.querySelector("#seats"));
const look = (p) => p.evaluate(() => { const G = BankApp.G, s = G.s, q = (x) => !!document.querySelector(x + ":not(:disabled)");
  return { over: s.over, busy: BankApp.busy, round: s.round, rid: s.rid, roll: s.roll, pot: s.pot, sc: s.scores, kinds: s.kinds, levels: s.levels, me: G.here[0], out: s.banked[G.here[0]], banked: s.banked, can: q("[data-act=bank]"), my: q("[data-act=roll]") }; });
const quit = async (p) => { await p.click('#tabs [data-tab="settings"]'); await p.click("#v-settings [data-act=quit]"); const sure = p.locator('.pf-dlg [data-a="1"]'); await p.waitForTimeout(300); if (await sure.isVisible().catch(() => false)) await sure.click(); await p.waitForFunction(() => !BankApp.G); };

async function whole(level, two) {
  const tag = `${level}, ${two ? "two leave" : "one leaves"}`, t0 = Date.now();
  const local = { "bank:settings": JSON.stringify({ mode: "online", rounds: 5, speed: "fast", computers: 3, level }) };
  const [A, B, C] = await Promise.all(["Ann", "Ben", "Cy"].map((n) => player(n, { local })));
  await ready(A, "Ann"); await A.click("[data-act=create]"); await A.waitForSelector(".code-big"); const code = (await A.textContent(".code-big")).trim();
  for (const [p, n] of [[B, "Ben"], [C, "Cy"]]) { await ready(p, n); await p.fill("#ocode", code); await p.click("[data-act=join]"); await A.waitForFunction((n) => document.querySelector(".lobby-seats").textContent.includes(n), n); }
  await A.click("[data-act=ostart]"); await Promise.all([A, B, C].map(table));
  let here = [A, B, C], s = await look(A), last = "", since = Date.now(); const gone = [], target = new Map([[A, 90], [B, 160], [C, 120]]);
  check(s.kinds.join() === "human,human,human,computer" && s.levels[3] === level, `${tag}: three people and a computer (${s.kinds} ${s.levels[3]})`);
  while (Date.now() - t0 < 400000) {
    for (const p of here) {
      s = await look(p); if (s.over) break;
      if ((!gone.length && s.roll >= 2) || (two && gone.length === 1 && s.round >= 2 && s.roll >= 2)) {
        const q = gone.length ? A : C; gone.push((await look(q)).me); await quit(q); here = here.filter((x) => x !== q); since = Date.now(); break;
      }
      if (s.busy) continue;
      if (s.can && !s.out && s.pot >= target.get(p)) await p.click("[data-act=bank]", { timeout: 1500 }).catch(() => {});
      else if (s.my) await p.click("[data-act=roll]", { timeout: 1500 }).catch(() => {});
    }
    if (s.over) break;
    const now = JSON.stringify([s.round, s.rid, s.banked]); if (now !== last) { last = now; since = Date.now(); }
    if (Date.now() - since > 45000) break;
    await B.waitForTimeout(80);
  }
  const ends = await Promise.all(here.map(async (p) => { const t = Date.now(); let e; do { e = await look(p); if (e.over) break; await p.waitForTimeout(200); } while (Date.now() - t < 15000); return e; }));
  check(gone.length === (two ? 2 : 1) && ends.every((e) => e.over && e.sc.join() === s.sc.join()), `${tag}: the room plays to its end (${s.over ? "over" : "STANDS STILL in round " + s.round + ", roll " + s.roll}, seats left ${gone}, scores ${s.sc}, ${Math.round((Date.now() - t0) / 1000)} s)`);
  const said = (await Promise.all(here.map((p) => p.evaluate(() => window.__said)))).flat().filter((t) => /your roll|your turn|not /i.test(t));
  check(!said.length, `${tag}: no error shown ${said.slice(0, 3).join(" | ")}`);
  await closeAll();
}
await warm();
for (const level of levels) for (const two of [false, true]) try { await whole(level, two); } catch (e) { console.log(String(e.stack || e).slice(0, 700)); bad++; await closeAll(); }
check(!errs.length, `no page errors ${errs.join(" | ").slice(0, 400)}`);
site.close();
console.log(bad ? bad + " FAILED" : "ALL PASS"); process.exit(bad ? 1 : 0);
