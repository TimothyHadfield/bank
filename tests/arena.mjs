// Arena: one computer version among n-1 copies of another, real engine, seeded, seats rotated.
// Usage: node tests/arena.mjs <new> <old> [games] [rounds] [sizes, e.g. 2,4,8]
// Versions: "base" = frozen baseline Hard (tests/baseline-ai.mjs), or any level in js/bots.mjs POLICIES (easy, medium, hard).
// Prints the new version's win share vs fair share (1/n) with a 95% interval. "base base" must come out even.
import { POLICIES } from "../js/bots.mjs";
import * as BASE from "./baseline-ai.mjs";
import { tournament } from "../tools/sim.mjs";

POLICIES.base = (s, me, r) => BASE.POLICIES.hard(s, me, r);
POLICIES.base2 = POLICIES.base;   // a distinct label so "base base2" is an old-vs-old check
const [a = "hard", b = "base", g = "400", r = "20", sz = "2,3,4,5,6,7,8"] = process.argv.slice(2);
const games = +g, rounds = +r;
for (const n of sz.split(",").map(Number)) {
  const share = tournament([a, ...Array(n - 1).fill(b)], games, { rounds })[0];
  const se = Math.sqrt(share * (1 - share) / games);
  const lo = share - 1.96 * se, hi = share + 1.96 * se;
  console.log(`${n}p  1 ${a} among ${b}: ${(100 * share).toFixed(1)}%  [${(100 * lo).toFixed(1)}, ${(100 * hi).toFixed(1)}]  fair ${(100 / n).toFixed(1)}%  (${games} games, ${rounds} rounds)`);
}
