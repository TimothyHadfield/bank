// Reads the counted cells by the bars of docs/fair-expert-plan.md (3, 5 and 8).   node tools/fair/read-count.mjs cells-2.jsonl cells-3.jsonl ...
import { readFileSync } from "node:fs";
const c = process.argv.slice(2).flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
const p = (x) => (100 * x).toFixed(1), simple = /^(T\d+|early|late)$/;
const EXCEPTION = (r) => r.n === 2 && r.rounds === 5 && r.type === "T10000";                 // the lead's, 2027-01-02, before the count
const types = [...new Set(c.map((r) => r.type))], want = 7 * 4 * 19, keys = new Set(c.map((r) => [r.n, r.rounds, r.type].join()));
console.log(`${c.length} cells (${keys.size} different, ${want} planned), games a cell: ${[...new Set(c.map((r) => r.games))]}`);
for (const n of [2, 3, 4, 5, 6, 7, 8]) {
  let bad = 0;
  for (const R of [5, 10, 15, 20]) {
    const v = c.filter((r) => r.n === n && r.rounds === R && r.type !== "exact"); if (!v.length) continue;
    const m = v.reduce((t, r) => t + r.diff, 0) / v.length, e = (1.96 * Math.sqrt(v.reduce((t, r) => t + r.diffSe ** 2, 0))) / v.length;
    const self = c.filter((r) => r.n === n && r.rounds === R && r.type === "exact");
    const low = v.concat(self).filter((r) => r.share + 1.96 * r.se < 1 / n), worse = v.filter((r) => simple.test(r.type) && r.diff + 1.96 * r.diffSe < -0.02);
    const weak = v.reduce((a, r) => (r.share < a.share ? r : a)), small = v.reduce((a, r) => (r.diff < a.diff ? r : a)), miss = worse.filter((r) => !EXCEPTION(r));
    bad += m - e <= 0 || low.length > 0 || miss.length > 0;
    console.log(`${n}p ${R}r: average ${p(v.reduce((t, r) => t + r.share, 0) / v.length)} against Hard's ${p(v.reduce((t, r) => t + r.hard, 0) / v.length)}, lead ${p(m)} +-${p(e)}; weakest ${weak.type} ${p(weak.share)}; smallest lead ${small.type} ${p(small.share)} against ${p(small.hard)}; below even: ${low.map((r) => `${r.type} ${p(r.share)}+-${p(1.96 * r.se)}`).join(" ") || "none"}; clearly worse than Hard: ${worse.map((r) => `${r.type} ${p(r.share)}/${p(r.hard)}${EXCEPTION(r) ? " (stated exception)" : ""}`).join(" ") || "none"}`);
  }
  console.log(`   ${n} players (even ${p(1 / n)}): ${bad ? "MISSES" : "passes"}`);
}
console.log("\nExpert (Hard), 20 rounds\n| Rival | " + [2, 3, 4, 5, 6, 7, 8].map((n) => n + "p").join(" | ") + " |");
for (const t of types) console.log(`| ${t} | ` + [2, 3, 4, 5, 6, 7, 8].map((n) => { const r = c.find((x) => x.n === n && x.rounds === 20 && x.type === t); return r ? `${p(r.share)} (${p(r.hard)})` : "-"; }).join(" | ") + " |");
