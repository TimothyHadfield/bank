// Bank — the Expert computer (docs/fair-expert-plan.md). Importing it registers the level "exact" in js/bots.mjs.
// It chooses right after the roll, before anybody else's choice on that pot is known, from what every player sees: the scores,
// the pot, the roll, the round, and who banked what on EARLIER pots. Its own draws come from a number of its own (s.salt),
// never from the dice, so the same pot always gets the same answer.
//   2 players  : solved play that holds up against the best possible rival (js/fair-duel.mjs)
//   3-8 players: a small network trained against itself and a crowd of other ways to play (js/fair-net.mjs)
import { POLICIES, unit } from "./bots.mjs";
import { bankChance, alone } from "./fair-duel.mjs";
import { NET } from "./fair-net.mjs";

const layer = ([w, b]) => ({ n: b.length, k: w.length / b.length, w: Float64Array.from(w), b: Float64Array.from(b) });
const L = Object.fromEntries(Object.entries(NET).map(([k, v]) => [k, layer(v)]));
function dense({ n, k, w, b }, x, relu) {
  const out = new Float64Array(n);
  for (let j = 0, o = 0; j < n; j++, o += k) { let t = b[j]; for (let i = 0; i < k; i++) t += w[o + i] * x[i]; out[j] = relu && t < 0 ? 0 : t; }
  return out;
}
const sq = (x) => [Math.sign(x), Math.tanh(x / 30), Math.tanh(x / 150), Math.tanh(x / 600)];

/** What the network looks at: [my view of the table, one list per rival]; the network reads each rival's list together with my own view (the same as tools/fair/table.py `inputs`). */
export function inputs(s, me) {
  const my = s.scores[me], pot = s.pot, left = s.opts.rounds - s.round, played = s.round - 1, rivals = [];
  let best = -Infinity, still = 0;
  for (let i = 0; i < s.n; i++) { if (!s.banked[i]) still++; if (i !== me) best = Math.max(best, s.scores[i]); }
  const own = [Math.log(Math.max(1, pot)) / 7, Math.tanh(pot / 150), Math.tanh(pot / 600), left / 20, 1 / (left + 1), +(left === 0), +(left === 1), s.n / 8, still / 8,
    ...sq(my - best), ...sq(my + pot - best)];
  for (let i = 0; i < s.n; i++) {
    if (i === me) continue;
    let nb = 0, lg = 0;
    for (const h of s.hist) if (h.g[i] > 0) { nb++; lg += Math.log(h.g[i]); }
    rivals.push([...sq(my - s.scores[i]), ...sq(my + pot - s.scores[i]), ...sq(my - s.scores[i] - pot), +!s.banked[i], nb / Math.max(1, played), lg / Math.max(1, nb) / 7, played / 20]);
  }
  return [own, rivals];
}

/** The network's chance to bank. */
export function netChance(s, me) {
  const [own, rivals] = inputs(s, me), { r1, r2 } = L, h = r2.n, o = own.length, k = r1.k - o, all = new Float64Array(2 * h + o), base = new Float64Array(r1.n), x = new Float64Array(r1.n);
  for (let j = 0; j < r1.n; j++) { let t = r1.b[j]; for (let i = 0, a = j * r1.k + k; i < o; i++) t += r1.w[a + i] * own[i]; base[j] = t; }   // my own view is the same for every rival
  for (const r of rivals) {
    for (let j = 0; j < r1.n; j++) { let t = base[j]; for (let i = 0, a = j * r1.k; i < k; i++) t += r1.w[a + i] * r[i]; x[j] = t > 0 ? t : 0; }
    for (let j = 0; j < h; j++) { let t = r2.b[j]; for (let i = 0, a = j * r2.k; i < r2.k; i++) t += r2.w[a + i] * x[i]; if (t > 0) { all[j] += t / 4; if (t > all[h + j]) all[h + j] = t; } }
  }
  all.set(own, 2 * h);
  return 1 / (1 + Math.exp(-dense(L.pi, dense(L.h2, dense(L.h1, all, true), true), false)[0]));
}

/** 2 players, nobody has banked all game: the biggest pot the rival let a 7 take in an EARLIER round (0 = none yet). */
const letGo = (s) => (s.scores[0] || s.scores[1] ? 0 : s.hist.reduce((m, h) => Math.max(m, h.peak || 0), 0));

/** The chance that seat `me` banks the current pot. */
export function chance(s, me) {
  if (s.roll < 3) return 0;                           // the next roll can't bust: waiting costs nothing
  if (s.n > 2) return netChance(s, me);
  const left = s.opts.rounds - s.round, lead = s.scores[me] - s.scores[1 - me];
  return s.banked[1 - me] ? +alone(left, lead, s.pot) : bankChance(left, lead, s.pot, s.opts.rounds, letGo(s));
}

export function exact(s, me) {
  return unit("x" + (s.salt || 0) + "." + me, s.rid, s.round) < chance(s, me);
}

POLICIES.exact = exact;
