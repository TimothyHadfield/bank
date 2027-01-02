// The counted read for docs/exact-computer-plan.md (bars 2, 3, 4, 5). Same seeds = same games.  node tests/exact-read.mjs
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { POLICIES } from "../js/bots.mjs";
import { exact } from "../js/exact.mjs";
import { chance } from "../js/exact-table.mjs";
import { match, line } from "./arena2p.mjs";

console.log("BAR 4: exact against today's Hard in a person's seat, 20 000 games each");
for (const rounds of [20, 5, 10, 15]) console.log(`  ${rounds} rounds: ${line(match("exact", "base", 20000, { rounds }))}`);

console.log("BAR 2: solved chance against simulation, 20 000 games each");
for (const [rounds, start] of [[20, 0], [10, -50], [10, -200], [2, -100]]) {
  const m = match("exact", "model", 20000, { rounds, start }), v = chance(rounds, -start);
  console.log(`  ${rounds} rounds, lead ${start}: solved ${(100 * v).toFixed(2)}%, simulated ${line(m)}, off by ${((m.share - v) / m.se).toFixed(2)} standard errors`);
}

console.log("BAR 3: never below half, 5 000 games each, 20 rounds (any lost lead would stop this script)");
for (const who of ["waiter", "sharp", "random", "easy", "medium"]) console.log(`  ${who}: ${line(match("exact", who, 5000))}`);

console.log("NOT A BAR, for scale: 5 000 games each, 20 rounds");
POLICIES.mute = exact;       // the same play, but the engine never lets it answer a bank (the offline app as it is today)
for (const [c, p] of [["base", "base"], ["base", "sharp"], ["mute", "base"], ["mute", "sharp"]]) console.log(`  computer ${c === "base" ? "Hard" : c === "mute" ? "exact that may not answer a bank" : c}, person ${p === "base" ? "Hard" : p}: ${line(match(c, p, 5000))}`);

const gz = (f) => gzipSync(readFileSync(new URL("../js/" + f, import.meta.url))).length;
console.log(`BAR 5: exact-table.mjs ${gz("exact-table.mjs")} bytes gzipped, exact.mjs ${gz("exact.mjs")}`);
