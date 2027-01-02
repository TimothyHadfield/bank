// Arena for 2 players with the app's real turn order: a computer seat against a seat played as a PERSON.
// After every roll the computer speaks first inside the engine, then the person decides seeing what it did.
//   node tests/arena2p.mjs <computer> <person> [games] [rounds] [seed]
// Computers: exact, easy, medium, hard, base (frozen Hard). People: the same names (that play style in a person's seat), or
//   model    the ordinary rival the catch-up table was solved for
//   waiter   never banks first, copies every bank: the perfect rival's best line
//   sharp    banks first at 100, copies banks when ahead, and after a computer bank rolls until it is ahead
//   random   banks 1 roll in 6
// Win = 1, tie = half. 95% interval from the games themselves; seats swap every game; same seed = same games.
import { setup, apply, canBankNow } from "../js/engine.mjs";
import { POLICIES } from "../js/bots.mjs";
import "../js/exact.mjs";
import * as BASE from "./baseline-ai.mjs";
import { mulberry } from "../tools/sim.mjs";
import { hazard } from "../tools/solve-exact.mjs";

POLICIES.base = (s, me, r) => BASE.POLICIES.hard(s, me, r);
const lead = (s, me) => s.scores[me] - s.scores[1 - me];
export const PEOPLE = {
  model: (s, me, rng) => {
    if (s.roll < 3) return false;
    if (s.banked[1 - me] && s.round === s.opts.rounds) return lead(s, me) + s.pot > 0;
    return rng() < hazard(s.pot);
  },
  waiter: (s, me) => s.banked[1 - me] && lead(s, me) + s.pot >= 0,
  sharp: (s, me) => (s.banked[1 - me] ? lead(s, me) + s.pot > 0 : lead(s, me) <= 0 && s.roll >= 3 && s.pot >= 100),
  random: (s, me, rng) => rng() < 1 / 6,
};
// baseline policies never bank before roll 3, except easy (js/bots.mjs decide)
const person = (name) => PEOPLE[name] || ((s, me, rng) => (s.roll >= 3 || name === "easy") && POLICIES[name](s, me, rng));

/** One game. Returns the computer's result: 1, 0.5 or 0. start = the computer's lead at the beginning. */
export function play(computer, who, { rounds = 20, seed = 1, seat = 0, start = 0, early = true } = {}) {
  const dice = mulberry(seed), mind = mulberry(seed ^ 0x5bd1e995), ask = person(who), h = 1 - seat;
  const seats = []; seats[seat] = { kind: "computer", name: "C" + seed }; seats[h] = { kind: "human", name: "H" + seed };
  const s = setup(2, { rounds: 20, early }, dice, seats);
  s.opts.rounds = rounds; s.levels[seat] = computer;
  s.scores[seat] = Math.max(0, start); s.scores[h] = Math.max(0, -start);
  let ahead = start > 0;
  while (!s.over) {
    if (computer === "exact" && s.roll === 0) {        // between rounds: a lead, once taken, must never go away
      if (ahead && lead(s, seat) <= 0) throw new Error("exact lost a lead, seed " + seed);
      ahead = lead(s, seat) > 0;
    }
    if (!s.banked[h] && canBankNow(s) && ask(s, h, mind)) apply(s, h, { t: "bank", rid: s.rid }, mind);
    else apply(s, s.roller, { t: "roll" }, dice);
  }
  const d = lead(s, seat);
  if (computer === "exact" && ahead && d <= 0) throw new Error("exact lost a lead, seed " + seed);
  return d > 0 ? 1 : d < 0 ? 0 : 0.5;
}

export function match(computer, who, games, opts = {}) {
  let w = 0, t = 0; const base = (opts.seed || 11) * 1000003;
  for (let g = 0; g < games; g++) { const r = play(computer, who, { ...opts, seed: base + g, seat: g % 2 }); if (r === 1) w++; else if (r) t++; }
  const share = (w + t / 2) / games, se = Math.sqrt(Math.max(0, (w + t / 4) / games - share * share) / games);
  return { games, w, t, l: games - w - t, share, se, lo: share - 1.96 * se, hi: share + 1.96 * se };
}
export const line = (m) => `${(100 * m.share).toFixed(2)}% [${(100 * m.lo).toFixed(2)}, ${(100 * m.hi).toFixed(2)}]  won ${m.w}, tied ${m.t}, lost ${m.l} of ${m.games}`;

if (process.argv[1] && process.argv[1].endsWith("arena2p.mjs")) {
  const [c = "exact", p = "base", g = "20000", r = "20", sd = "11"] = process.argv.slice(2);
  console.log(`${c} vs ${p} (a person's seat), ${r} rounds: ${line(match(c, p, +g, { rounds: +r, seed: +sd }))}`);
}
