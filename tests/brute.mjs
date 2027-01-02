// Independent check of tools/solve-worst.mjs: plain minimax over the REAL engine (js/engine.mjs apply), no shared code.
// Small game: dice with only a few faces, `cap` rolls a round (the roll after that is always a 7), few rounds.
import { setup, apply, canBankNow, winners } from "../js/engine.mjs";

const copy = (s) => ({ ...s, scores: s.scores.slice(), banked: s.banked.slice(), gains: s.gains.slice(), hist: [], ev: [] });
const dice = (a, b) => { const q = [(a - 0.5) / 6, (b - 0.5) / 6]; return () => q.shift(); };

/** Computer (seat 0) win chance against a perfect rival (seat 1), starting `D` ahead. */
export function brute({ rounds, cap, faces: FACES = [1, 3, 6], reply, early = true, D = 0 }) {
  const memo = new Map();
  const s0 = setup(2, { rounds: 5, early }, () => 0, [{ kind: "human" }, { kind: "human" }]);
  s0.opts.rounds = rounds; s0.scores = [Math.max(0, D), Math.max(0, -D)];
  const bank = (s, seat) => apply(copy(s), seat, { t: "bank", rid: s.rid });
  const rollOn = (s) => {
    const list = s.roll >= cap ? [[3, 4]] : FACES.flatMap((a) => FACES.map((b) => [a, b]));
    let v = 0;
    for (const [a, b] of list) v += first(apply(copy(s), s.roller, { t: "roll" }, dice(a, b)));
    return v / list.length;
  };
  // after a roll (or at the start of a round): the computer speaks first
  function first(s) {
    if (s.over) { const w = winners(s); return w.length === 2 ? 0.5 : w[0] === 0 ? 1 : 0; }
    const key = [s.round, s.roll, s.pot, s.scores[0] - s.scores[1], s.banked[0] ? 1 : 0, s.banked[1] ? 1 : 0].join();
    if (memo.has(key)) return memo.get(key);
    let v;
    if (!canBankNow(s)) v = rollOn(s);
    else if (s.banked[0]) v = second(s);
    else v = Math.max(second(bank(s, 0)), s.banked[1] ? rollOn(s) : second(s));
    memo.set(key, v);
    return v;
  }
  // then the rival, knowing what the computer did; a bank may give the computer the last word
  function second(s) {
    if (s.over || s.roll === 0) return first(s);     // the computer's bank ended the round
    const after = bank(s, 1);
    let b;
    if (after.over || after.roll === 0) b = first(after);
    else b = reply ? Math.max(first(bank(after, 0)), rollOn(after)) : rollOn(after);
    return Math.min(b, rollOn(s));
  }
  return first(s0);
}

/** The same small game with the computer's side played by the REAL engine and a real level (its answers to a bank included):
 *  only the rival chooses, and takes the worst for the computer. The roll cap is not in the rules, so the rival may not use
 *  it: no bank on the capped roll itself. */
export function bruteLevel({ level, rounds, cap, faces, D = 0 }) {
  const memo = new Map();
  const s0 = setup(2, { rounds: 5 }, () => 0, [{ kind: "computer", name: "Ava", level }, { kind: "human" }]);
  s0.opts.rounds = rounds; s0.scores = [Math.max(0, D), Math.max(0, -D)];
  const rollOn = (s) => {
    const list = s.roll >= cap ? [[3, 4]] : faces.flatMap((a) => faces.map((b) => [a, b]));
    let v = 0;
    for (const [a, b] of list) v += value(apply(copy(s), s.roller, { t: "roll" }, dice(a, b)));
    return v / list.length;
  };
  function value(s) {
    if (s.over) { const w = winners(s); return w.length === 2 ? 0.5 : w[0] === 0 ? 1 : 0; }
    const key = [s.round, s.roll, s.pot, s.scores[0] - s.scores[1], s.banked[0] ? 1 : 0, s.banked[1] ? 1 : 0].join();
    if (memo.has(key)) return memo.get(key);
    let v = rollOn(s);
    if (canBankNow(s) && !s.banked[1] && s.roll !== cap) v = Math.min(v, value(apply(copy(s), 1, { t: "bank", rid: s.rid })));
    memo.set(key, v);
    return v;
  }
  return value(s0);
}
