// Expert in online rooms, headless on the Firebase emulators (made-up players, nothing real). Run from ../_online:
//   firebase emulators:exec --only firestore,auth --project th-board-games "node <bank>/tests/expert-online.mjs [shots dir]"
// 1. One person and one computer: a whole 10-round game, the computer answers banks on the same pot, a reload in mid-round.
// 2. Two people with Expert saved: no computer plays.  3. Three seats: the room is Hard, not Expert.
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
const create = async (p, name) => { await ready(p, name); await p.click("[data-act=create]"); await p.waitForSelector(".code-big").catch(async () => { throw new Error("no room; said: " + JSON.stringify(await p.evaluate(() => __said))); }); return (await p.textContent(".code-big")).trim(); };
const table = (p) => p.waitForFunction(() => window.BankApp && BankApp.G && BankApp.G.mode === "online" && document.querySelector("#seats"));
const look = (p) => p.evaluate(() => { const G = BankApp.G, s = G.s; return { over: s.over, busy: BankApp.busy, round: s.round, rid: s.rid, roll: s.roll, pot: s.pot, sc: s.scores, levels: s.levels, kinds: s.kinds, b: s.banked, can: !!document.querySelector("[data-act=bank]:not(:disabled)"), my: !!document.querySelector("[data-act=roll]:not(:disabled)") }; });
await warm();
try {
  const A = await player("Ann", { local: set({ rounds: 10 }) });
  await create(A, "Ann"); await A.click("[data-act=ostart]"); await table(A);
  let s = await look(A);
  check(s.levels[1] === "exact" && s.kinds.join() === "human,computer", `1 and 1: the computer is Expert (${s.kinds} ${s.levels})`);
  if (shots) await A.screenshot({ path: join(shots, "online-start.png") });
  let answered = 0, same = 0, missed = 0, reloaded = 0, seat = await A.evaluate(() => BankApp.G.here[0]), t0 = Date.now();
  for (; Date.now() - t0 < 300000;) {
    s = await look(A); if (s.over) break;
    if (s.busy) { await A.waitForTimeout(60); continue; }
    if (!reloaded && s.round > 1 && s.roll >= 2) { await A.reload(); await table(A); const r = await look(A); reloaded = r.levels[1] === "exact" && r.round >= s.round ? 1 : -1; continue; }
    // it answers mostly from in front: small banks let it take the lead, and then it answers the next ones
    if (s.can && !s.b[seat] && s.pot >= 15) {
      let why = "clicked"; await A.click("[data-act=bank]", { timeout: 1500 }).catch((e) => { why = String(e).slice(0, 900); });
      if (why !== "clicked") { missed++; continue; } // the computer rolled under the press: press again
      await A.waitForFunction((k) => { const s = BankApp.G.s; return s.over || s.round !== k.round || s.banked[0]; }, s, { timeout: 20000 }).catch(async () => { if (shots) await A.screenshot({ path: join(shots, "online-stuck.png") }); throw new Error(`stuck after Bank; before ${JSON.stringify(s)}; now ${JSON.stringify(await look(A))}; click: ${why}`); });
      const e = await A.evaluate(() => BankApp.G.s.ev.filter((x) => x.t === "bank"));
      if (e.length === 2 && e[0].seat === seat) { answered++; if (e[0].pot === e[1].pot) same++; if (answered === 1 && shots) { await A.waitForTimeout(1200); await A.screenshot({ path: join(shots, "online-answered.png") }); } }
    } else if (s.my) await A.click("[data-act=roll]", { timeout: 1500 }).catch(() => {});
    else await A.waitForTimeout(100);
  }
  check(s.over, `1 and 1: whole game played online (${s.sc})`);
  check(answered > 0 && same === answered, `1 and 1: it answered ${answered} banks on the same pot (${missed} presses missed)`);
  check(reloaded === 1, "1 and 1: the host reloads in mid-round, the computer is still Expert");
  const H = await player("Hal", { local: set({}) }), G = await player("Gus", { local: set({ level: "easy" }) });
  const code = await create(H, "Hal"); await ready(G, "Gus"); await G.fill("#ocode", code); await G.click("[data-act=join]");
  await H.waitForFunction(() => /Gus/.test(document.querySelector(".lobby-seats").textContent)); await H.click("[data-act=ostart]"); await Promise.all([table(H), table(G)]);
  s = await look(G); check(s.kinds.join() === "human,human", "two people with Expert saved: two people play");
  const T = await player("Tess", { local: set({ computers: 2 }) });
  await create(T, "Tess"); await T.click("[data-act=ostart]"); await table(T); s = await look(T);
  check(s.levels.join() === "hard,hard,hard", `three seats: the computers are Hard (${s.levels})`);
} catch (e) { console.log(String(e.stack || e).slice(0, 900)); bad++; }
check(!errs.length, `no page errors ${errs.join(" | ").slice(0, 400)}`);
await closeAll(); site.close();
console.log(bad ? bad + " FAILED" : "ALL PASS"); process.exit(bad ? 1 : 0);
