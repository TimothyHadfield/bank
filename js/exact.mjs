// Bank — the exact 2-player computer (docs/exact-computer-plan.md). OFF: nothing in the app loads this file yet.
// Importing it registers the level "exact" in js/bots.mjs; js/engine.mjs then accepts that level and lets it answer a bank
// on the same pot. It sees only what every player sees: the scores, the pot, the roll number and who has banked.
//   ahead    : never bank first; when the rival banks, bank the same pot. The lead can't shrink: a certain win.
//   level    : never bank first; when the rival banks, roll until ahead, then bank (one roll is enough).
//   behind   : the move that catches an ordinary rival most often (solved table, tools/solve-exact.mjs).
// More than 2 players: plays like Hard.
import { POLICIES } from "./bots.mjs";
import { chance, bankFirst } from "./exact-table.mjs";

const ADDS = [[3, 2], [4, 2], [5, 4], [6, 4], [8, 4], [9, 4], [10, 2], [11, 2]];

/** Alone in the round, n behind before banking, pot P <= n: my win chance if I roll once more (and then play on well). */
export function rollOn(left, n, P) {
  const a = new Float64Array(n + 1), at = (q) => (q > n ? 1 : a[q]), lose = chance(left, n);
  for (let q = n; ; q--) {
    let v = 6 * lose + 6 * at(2 * q);
    for (const [s, c] of ADDS) v += c * at(q + s);
    v /= 36;
    if (q === P) return v;
    a[q] = q === n ? v : Math.max(chance(left, n - q), v);   // exactly level: one more roll, never settle for it
  }
}

export function exact(s, me, rng) {
  if (s.n !== 2) return POLICIES.hard(s, me, rng);
  if (s.roll < 3) return false;                       // the next roll can't bust: waiting costs nothing
  const left = s.opts.rounds - s.round, D = s.scores[me] - s.scores[1 - me];
  if (!s.banked[1 - me]) return D < 0 && bankFirst(left, -D, s.pot);
  if (D + s.pot > 0) return true;
  if (D + s.pot === 0) return false;
  return chance(left, -D - s.pot) >= rollOn(left, -D, s.pot);
}

POLICIES.exact = exact;
