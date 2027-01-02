// Independent check of Bank's Expert: own dice, own rules, nothing from the site's engine.
// The site's decision functions get a frozen copy holding only public fields; any other field read is recorded.
const root = process.argv[2], part = process.argv[3], G = +process.argv[4];
const { exact } = await import(root + "/js/exact.mjs");
const { hard, POLICIES } = await import(root + "/js/bots.mjs");
import { randomInt } from "node:crypto";
const d6 = () => randomInt(1, 7);
const reads = new Set();
const trap = () => { throw new Error("asked for randomness"); };
function view(s) {
  const o = { n: s.n, scores: [...s.scores], banked: [...s.banked], pot: s.pot, roll: s.roll, round: s.round, rid: s.rid, names: s.names, opts: { rounds: s.rounds }, hist: s.hist, salt: s.salt };   // hist: who banked what in EARLIER rounds; salt: the computer's own number
  return new Proxy(Object.freeze(o), { get(t, k) { if (typeof k === "string") reads.add(k); return t[k]; } });
}
const ask = (f, s, i) => !!f(view(s), i, trap);
// seats: functions(state, me). Seat 0 = the computer tested. mode: answer = it may bank the same pot after the rival did.
function play(seats, rounds, answer) {
  const n = seats.length, s = { n, rounds, scores: Array(n).fill(0), rid: 0, hist: [], salt: randomInt(1e9), names: seats.map((_, i) => "P" + i + "x" + randomInt(1e6)) };
  for (s.round = 1; s.round <= rounds; s.round++) {
    s.pot = 0; s.roll = 0; s.banked = Array(n).fill(false); const g = Array(n).fill(0);
    const bank = (i) => { s.scores[i] += s.pot; s.banked[i] = true; g[i] = s.pot; };
    for (;;) {
      const a = d6(), b = d6(), t = a + b; s.roll++; s.rid++;
      if (s.roll <= 3) s.pot += t === 7 ? 70 : t;
      else if (t === 7) break;
      else s.pot = a === b ? s.pot * 2 : s.pot + t;
      if (s.roll >= 3) {
        const first = !s.banked[0] && ask(seats[0], s, 0);             // chosen before anybody else, shown to nobody yet
        const before = [...s.banked], want = [];
        for (let i = 1; i < n; i++) if (!s.banked[i] && ask(seats[i], s, i)) want.push(i);
        if (first) bank(0); want.forEach(bank);
        if (answer && want.length && !s.banked[0] && ask(seats[0], s, 0)) bank(0);
      }
      if (s.banked.every(Boolean)) break;
    }
    s.hist.push(s.banked.every(Boolean) ? { g } : { g, peak: s.pot });       // peak: the pot the 7 took, seen by everybody
  }
  const top = Math.max(...s.scores), w = s.scores.filter((x) => x === top).length;
  return { share: s.scores[0] === top ? 1 / w : 0, win: s.scores[0] === top && w === 1, tie: s.scores[0] === top && w > 1, all0: top === 0 };
}
const at = (T) => (s) => s.pot >= T;
function run(label, seats, rounds, answer, g = G) {
  let w = 0, t = 0, sh = 0, z = 0;
  for (let i = 0; i < g; i++) { const r = play(seats, rounds, answer); w += r.win; t += r.tie; sh += r.share; z += r.all0; }
  const p = sh / g, e = 1.96 * Math.sqrt(Math.max(p * (1 - p), 1e-9) / g);
  console.log(`${label.padEnd(46)} won ${(100 * w / g).toFixed(1)}%  tied ${(100 * t / g).toFixed(1)}%  lost ${(100 * (g - w - t) / g).toFixed(1)}%  (share ${(100 * p).toFixed(1)} +-${(100 * e).toFixed(1)}; 0-0 games ${(100 * z / g).toFixed(1)}%)`);
}
if (part === "duel") for (const ans of [false]) {       // it used to run [true, false]: the old Expert could react to your bank
  console.log("--- Expert, never asked again about a pot somebody banked");
  run("vs Hard", [exact, hard], 20, ans);
  for (const T of [100, 150, 200, 300, 500, 1000, 3000, 10000]) run("vs always bank at " + T, [exact, at(T)], 20, ans);
}
if (part === "swap") {
  console.log("--- who gets the last word? (no Expert)");
  run("Hard (speaks first) vs Hard", [hard, hard], 20, false);
  run("Hard + may answer vs Hard", [hard, hard], 20, true);
  const copy = (base) => (s, me) => { const o = 1 - me; if (s.scores[me] > s.scores[o]) return s.banked[o] || false; return s.banked[o] ? s.scores[me] + s.pot > s.scores[o] : base(s, me); };
  run("Expert vs a person who copies when ahead", [exact, copy(hard)], 20, false);
  run("Hard vs the same person", [hard, copy(hard)], 20, false);
}
if (part === "many") for (let n = 3; n <= 8; n++) {
  const mix = [hard, POLICIES.medium, at(150), at(200), at(300), at(500), POLICIES.easy];
  for (const [who, f] of [["Expert", exact], ["Hard", hard]]) {
    run(`${n} players (even ${(100 / n).toFixed(1)}%): ${who} vs Mediums`, [f, ...Array(n - 1).fill(POLICIES.medium)], 20, false);
    run(`${n} players: ${who} vs all bank at 200`, [f, ...Array(n - 1).fill(at(200))], 20, false);
    run(`${n} players: ${who} vs all bank at 300`, [f, ...Array(n - 1).fill(at(300))], 20, false);
    run(`${n} players: ${who} vs a mix`, [f, ...mix.slice(0, n - 1)], 20, false);
  }
}
console.log("fields read by the computers:", [...reads].join(", "));
