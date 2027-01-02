// Win shares of the Expert at tables of 2 to 8 against every type of rival, next to Hard in the same seat on the same dice.
//   node tools/fair/arena.mjs --n 3,4 --rounds 5,20 --games 20000 --seed 20270102 [--types hard,T200,...] [--out file.jsonl]
// Everybody chooses on the same pot at the same moment; a seat is shown the table as it was before anybody banked that pot.
// Own dice and round loop (not js/engine.mjs); the players are the site's own functions. A tie is a shared win.
import { fork } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decide, unit } from "../../js/bots.mjs";
import "../../js/exact.mjs";

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mixSeed = (...v) => { let h = 2166136261; for (const x of v) { h = Math.imul(h ^ x, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; } return h >>> 0; };

const level = (l) => (s, i) => decide(s, i);
const someone = (s) => s.banked.some(Boolean);
const top = (s, i) => Math.max(...s.scores.filter((_, j) => j !== i));
/** Rival types. A function sees what a person sees when choosing: scores, pot, roll, round, who banked EARLIER pots. */
export const TYPES = {
  easy: level(), medium: level(), hard: level(), exact: level(),
  T50: (s) => s.pot >= 50, T100: (s) => s.pot >= 100, T150: (s) => s.pot >= 150, T200: (s) => s.pot >= 200, T300: (s) => s.pot >= 300,
  T500: (s) => s.pot >= 500, T1000: (s) => s.pot >= 1000, T10000: (s) => s.pot >= 10000,
  copier: (s) => s.pot >= 200 || someone(s),                                              // or on the pot after the first bank
  follower: (s) => someone(s),                                                            // never first
  chaser: (s, i) => (s.scores[i] >= top(s, i) ? s.pot >= 120 : s.scores[i] + s.pot > top(s, i)),
  early: (s) => s.roll >= 4, late: (s) => s.roll >= 9,
  person: (s, i) => s.pot >= 80 * Math.exp(1.5 * unit(s.names[i], s.round, 11)),          // a new target every round, 80 to 360
};
if (process.env.FAIR_LIVE) {   // folder of another build: its Expert plays as "live"
  const at = new URL("js/", pathToFileURL(process.env.FAIR_LIVE + "/")), other = await import(new URL("bots.mjs", at).href); await import(new URL("exact.mjs", at).href);
  TYPES.live = (s, i) => other.decide({ ...s, levels: s.levels.map((l, j) => (j === i ? "exact" : l)) }, i);
}
const LEVEL = new Set(["easy", "medium", "hard", "exact"]);
const MIXED = ["easy", "medium", "hard", "T100", "T200", "T300", "T500", "T10000", "copier", "chaser", "early", "late", "person"];

/** One game. Seat `me` plays `hero`, the others `rivals`. Dice depend only on seed and round. */
export function play(hero, rivals, rounds, seed, me) {
  const n = rivals.length + 1, kinds = rivals.slice(); kinds.splice(me, 0, hero);
  const s = { n, round: 1, roll: 0, pot: 0, rid: 0, salt: mixSeed(seed, 77), opts: { rounds, early: true }, hist: [], names: kinds.map((_, i) => "P" + i + "x" + (seed % 99991)),
    kinds: kinds.map(() => "computer"), levels: kinds.map((k) => (LEVEL.has(k) ? k : "medium")), scores: Array(n).fill(0), banked: null, gains: null };
  for (; s.round <= rounds; s.round++) {
    const rng = mulberry(mixSeed(seed, s.round)), d = () => 1 + Math.floor(rng() * 6);
    s.pot = 0; s.roll = 0; s.banked = Array(n).fill(false); s.gains = Array(n).fill(0); let bust = false;
    for (;;) {
      const a = d(), b = d(), t = a + b; s.roll++; s.rid++;
      if (s.roll <= 3) s.pot += t === 7 ? 70 : t; else if (t === 7) { bust = true; break; } else s.pot = a === b ? s.pot * 2 : s.pot + t;
      const want = [];
      for (let i = 0; i < n; i++) if (!s.banked[i] && (s.roll >= 3 || kinds[i] === "easy") && TYPES[kinds[i]](s, i)) want.push(i);
      for (const i of want) { s.banked[i] = true; s.gains[i] = s.pot; s.scores[i] += s.pot; }
      if (s.banked.every(Boolean)) break;
    }
    s.hist.push({ r: s.round, g: s.gains, bust, rolls: s.roll, ...(bust && { peak: s.pot }) });
  }
  const hi = Math.max(...s.scores), w = s.scores.filter((v) => v === hi).length;
  return { share: s.scores[me] === hi ? 1 / w : 0, tie: s.scores[me] === hi && w > 1, zero: hi === 0, scores: s.scores };
}
const rivalsFor = (type, n, seed) => Array.from({ length: n - 1 }, (_, i) => (type === "mix" ? MIXED[Math.floor(unit("mix", seed, i) * MIXED.length)] : type));

/** hero in the seat, and `against` in the same seat on the same dice (the fields called hard*). */
export function cell({ n, rounds, type, games, seed, hero = "exact", against = "hard" }) {
  let e = 0, e2 = 0, h = 0, h2 = 0, d2 = 0, tie = 0, zero = 0;
  for (let g = 0; g < games; g++) {
    const sd = mixSeed(seed, n, rounds, g), riv = rivalsFor(type, n, sd), me = g % n;
    const a = play(hero, riv, rounds, sd, me), b = type === "exact" && hero === "exact" ? a : play(against, riv, rounds, sd, me);
    e += a.share; e2 += a.share ** 2; h += b.share; h2 += b.share ** 2; d2 += (a.share - b.share) ** 2; tie += a.tie; zero += a.zero;
  }
  const se = (x, x2) => Math.sqrt(Math.max(x2 / games - (x / games) ** 2, 0) / games);
  return { n, rounds, type, games, ...(hero !== "exact" && { hero }), ...(against !== "hard" && { against }), share: e / games, se: se(e, e2), hard: h / games, hardSe: se(h, h2), diff: (e - h) / games, diffSe: se(e - h, d2), tie: tie / games, zero: zero / games };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.send) process.on("message", (c) => process.send(cell(c)));
  else {
    const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; }, nums = (v) => v.split(",").map(Number);
    const types = arg("types", "exact,mix,easy,medium,hard,T50,T100,T150,T200,T300,T500,T1000,T10000,copier,follower,chaser,early,late,person").split(","), out = arg("out");
    const todo = []; for (const n of nums(arg("n", "2,3,4,5,6,7,8"))) for (const rounds of nums(arg("rounds", "5,10,15,20"))) for (const type of types) todo.push({ n, rounds, type, games: +arg("games", "20000"), seed: +arg("seed", "1"), hero: arg("hero", "exact"), against: arg("against", "hard") });
    const done = []; if (out) writeFileSync(out, "");
    await Promise.all(Array.from({ length: +arg("procs", cpus().length) }, () => new Promise((ok) => {
      const k = fork(fileURLToPath(import.meta.url)), next = () => { const c = todo.shift(); if (c) k.send(c); else { k.kill(); ok(); } };
      k.on("message", (r) => { done.push(r); if (out) appendFileSync(out, JSON.stringify(r) + "\n"); next(); }); next();
    })));
    const p = (x) => (100 * x).toFixed(1);
    for (const n of new Set(done.map((r) => r.n))) for (const rounds of new Set(done.map((r) => r.rounds))) {
      const c = done.filter((r) => r.n === n && r.rounds === rounds).sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type)); if (!c.length) continue;
      const v = c.filter((r) => r.type !== "exact"), m = v.reduce((t, r) => t + r.diff, 0) / v.length, se = Math.sqrt(v.reduce((t, r) => t + r.diffSe ** 2, 0)) / v.length;
      const low = v.filter((r) => r.share + 1.96 * r.se < 1 / n).map((r) => r.type);
      const worse = v.filter((r) => /^(T\d+|early|late)$/.test(r.type) && r.diff + 1.96 * r.diffSe < -0.02).map((r) => r.type);          // bar 8
      console.log(`${n}p ${rounds}r even ${p(1 / n)}: over ${arg("against", "hard")} ${p(m)} +-${p(1.96 * se)}; below even: ${low.join(" ") || "none"}; clearly worse than Hard: ${worse.join(" ") || "none"} | ` + c.map((r) => `${r.type} ${p(r.share)}(${p(r.hard)})`).join(" "));
    }
  }
}
