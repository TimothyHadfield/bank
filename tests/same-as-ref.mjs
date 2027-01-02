// Easy, Medium and Hard (and the guided game's tutor) play exactly as in another version of the code: whole games on the
// same dice, compared state by state.  node tests/same-as-ref.mjs [git ref, default origin/main] [games per case, default 60]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as now from "../js/engine.mjs";
import "../js/exact.mjs";                                         // loaded, as in the app
import { mulberry } from "../tools/sim.mjs";

const [ref = "origin/main", N = 60] = process.argv.slice(2), root = fileURLToPath(new URL("..", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "bank-ref-"));
let bad = 0, games = 0, states = 0;
try {
  for (const f of ["engine", "bots", "net-weights"]) writeFileSync(join(dir, f + ".mjs"), execFileSync("git", ["show", `${ref}:js/${f}.mjs`], { cwd: root, maxBuffer: 1e8 }));
  const old = await import(pathToFileURL(join(dir, "engine.mjs")).href);
  for (const level of ["easy", "medium", "hard", "tutor"]) for (const n of [2, 3, 5, 8]) for (const rounds of [5, 20]) for (let g = 0; g < N; g++) {
    const seats = Array.from({ length: n }, (_, i) => (i ? { kind: "computer", name: "C" + i + g, level } : { kind: "human", name: "You" }));
    const online = g % 2, play = (E) => {                          // odd games: the level only as an option and bot() for computers, as online
      const rng = mulberry(g * 31 + n), me = mulberry(g + 7), out = [];
      const asked = level === "tutor" ? "hard" : level;            // js/app.mjs sets the guided game up as Hard, then renames the level
      let s = E.setup(n, { rounds, early: g % 3 > 0, level: online ? asked : undefined }, rng, seats.map(({ kind, name, level: l }) => (online ? { kind, name } : { kind, name, level: l && asked })));
      if (level === "tutor") s.levels = s.levels.map((l, i) => (i ? "tutor" : l));
      while (!s.over) {
        const r = s.roller;
        if (!s.banked[0] && E.canBankNow(s) && me() < 0.15) s = E.apply(s, 0, { t: "bank", rid: s.rid }, rng);
        else s = E.apply(s, r, online && s.kinds[r] === "computer" ? E.bot({ state: s }, r, rng) : { t: "roll" }, rng);
        out.push(JSON.stringify(s));
      }
      return out;
    };
    const a = play(now), b = play(old); games++; states += a.length;
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) { if (!bad++) console.log("DIFFERENT", level, n, rounds, g); }
  }
} finally { rmSync(dir, { recursive: true }); }
console.log(`${games} games, ${states} states against ${ref}: ${bad ? bad + " DIFFERENT" : "all the same"}`);
process.exit(bad ? 1 : 0);
