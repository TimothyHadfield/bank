// Builds js/exact-table.mjs: how the exact 2-player computer catches up when it is behind.
//   node tools/solve-exact.mjs            print the solved values
//   node tools/solve-exact.mjs write      also write js/exact-table.mjs
//
// Ahead or level, the play is forced by the proof in docs/exact-computer-plan.md (wait, answer every bank) and ahead is a
// certain win. Behind, a perfect rival can't be caught, so every move is equally "exact"; the only useful question is which
// move catches an ORDINARY rival most often. That rival is a fixed model, chosen before any counted game and not fitted to Hard:
//   after roll 3 and every later roll it banks with chance hazard(pot), whatever the scores; once the computer has banked
//   in the last round it keeps rolling until it is ahead.
import { writeFileSync } from "node:fs";

export const MODEL = { from: 75, slope: 1 / 250, cap: 0.6 };
export const hazard = (P, m = MODEL) => Math.min(m.cap, Math.max(0, (P - m.from) * m.slope));
const ADDS = [[3, 2], [4, 2], [5, 4], [6, 4], [8, 4], [9, 4], [10, 2], [11, 2]].map(([a, c]) => [a, c / 36]);
const SAFE = [[2, 1], [3, 2], [4, 3], [5, 4], [6, 5], [70, 6], [8, 5], [9, 4], [10, 3], [11, 2], [12, 1]].map(([a, c]) => [a, c / 36]);
const FIRST = 400;      // the computer only banks first when that puts it ahead, on pots up to this (bigger never paid)

/** U[left][d] = chance to win when d behind with `left` rounds still to play (d = 0: level).
 *  top[left][d] = biggest pot to bank first on when d behind (0 = never); it applies to pots d+1 .. top. */
export function solveModel({ rounds = 20, DM = 3000, PM = 3000, model = MODEL } = {}) {
  const U = [Float64Array.from({ length: DM + 1 }, (_, d) => (d ? 0 : 0.5))], top = [];
  let split = 0;
  for (let k = 1; k <= rounds; k++) {
    const u = U[k - 1], last = k === 1;
    const vn = (D) => (D > 0 ? 1 : D < -DM ? 0 : u[-D]);
    // computer alone, n behind before banking: a[n][P] after roll 3+ (bank or roll, whichever is better)
    const S = DM + 1, a = new Float64Array(S * S);
    for (let n = 1; n <= DM; n++) {
      const o = n * S, lose = u[n] / 6;
      for (let P = n; P >= 1; P--) {
        let v = lose + (2 * P > n ? 1 : a[o + 2 * P]) / 6;
        for (const [s, p] of ADDS) v += p * (P + s > n ? 1 : a[o + P + s]);
        a[o + P] = P === n ? v : Math.max(u[n - P], v);                 // exactly level: roll once more, never settle for it
      }
    }
    const alone = (n, P) => (n > DM ? 0 : P > n ? 1 : a[n * S + P]);
    // rival alone, computer G ahead after its bank: value when the rival rolls on from pot P
    const rivalOn = [];
    for (let G = 1; G < FIRST; G++) {
      const g0 = new Float64Array(PM + 1), g1 = new Float64Array(PM + 1), at = (q) => (q > PM ? vn(G - q) : g1[q]);
      for (let P = PM; P >= 1; P--) {
        let v = vn(G) / 6 + at(2 * P) / 6;
        for (const [s, p] of ADDS) v += p * at(P + s);
        g0[P] = v;
        const h = last ? (G - P < 0 ? 1 : 0) : hazard(P, model);
        g1[P] = h * vn(G - P) + (1 - h) * v;
      }
      rivalOn[G] = g0;
    }
    const nu = new Float64Array(DM + 1), tops = new Uint16Array(FIRST);
    for (let d = 0; d <= DM; d++) {
      const b = new Float64Array(PM + 1), at = (q) => (q > PM ? u[d] : b[q]);
      let prev = false;
      for (let P = PM; P >= 1; P--) {
        let on = u[d] / 6 + at(2 * P) / 6;
        for (const [s, p] of ADDS) on += p * at(P + s);
        const h = hazard(P, model);
        b[P] = h * alone(d + P, P) + (1 - h) * on;
        if (d > 0 && P > d && P <= FIRST) {                            // level: banking first gives up the guarantee
          const bf = h * u[d] + (1 - h) * rivalOn[P - d][P], yes = bf > b[P];
          if (yes) { b[P] = bf; if (!tops[d]) tops[d] = P; else if (!prev) split++; }
          else if (tops[d]) split++;
          prev = yes;
        }
      }
      // rolls 1 and 2 can't be followed by a bust: the model never banks there, and neither does the computer
      let t = b;
      for (const size of [141, 71, 1]) { const from = t; t = Float64Array.from({ length: size }, (_, P) => { let v = 0; for (const [s, p] of SAFE) v += p * from[P + s]; return v; }); }
      nu[d] = t[0];
    }
    U.push(nu); top.push(tops);
  }
  return { U, top, split, DM, PM };
}

// The margins whose values are shipped; between them the value is a straight line.
export const KNOTS = [];
for (let d = 0; d <= 3000; d += d < 40 ? 1 : d < 200 ? 5 : d < 1000 ? 25 : 100) KNOTS.push(d);

if (process.argv[1] && process.argv[1].endsWith("solve-exact.mjs")) {
  const t = Date.now(), { U, top, split } = solveModel();
  console.log(`solved in ${((Date.now() - t) / 1000).toFixed(0)} s; positions where "bank first" is not one run of pots: ${split}`);
  for (const k of [1, 2, 5, 10, 15, 20]) console.log(`${k} rounds to play: ` + [0, 1, 20, 50, 100, 200, 400, 800, 1200, 2000].map((d) => `-${d}: ${U[k][d].toFixed(4)}`).join("  "));
  for (const left of [0, 1, 4, 9, 19]) console.log(`left ${left} bank first up to: ` + [1, 10, 20, 50, 80, 100, 120, 150].map((d) => `-${d}: ${top[left][d]}`).join("  "));
  let worst = 0;
  for (const u of U) for (let i = 1; i < KNOTS.length; i++) for (let d = KNOTS[i - 1]; d < KNOTS[i]; d++) {
    const w = (d - KNOTS[i - 1]) / (KNOTS[i] - KNOTS[i - 1]);
    worst = Math.max(worst, Math.abs(u[d] - (u[KNOTS[i - 1]] * (1 - w) + u[KNOTS[i]] * w)));
  }
  console.log(`biggest error of the shipped straight lines: ${worst.toFixed(4)}`);
  if (process.argv[2] === "write") {
    const deep = Math.max(...top.map((t) => t.findLastIndex((x) => x))) + 1;
    writeFileSync(new URL("../js/exact-table.mjs", import.meta.url), `// Made by tools/solve-exact.mjs: do not edit. Used only by js/exact.mjs.
const K = ${JSON.stringify(KNOTS)};
// chance to win in 1/10000, one row per number of rounds still to play (0 to 20), one value per margin in K
const U = [
${U.map((u) => `[${KNOTS.map((d) => Math.round(u[d] * 10000)).join()}]`).join(",\n")}];
// biggest pot to bank first on, one row per number of rounds after this one (0 to 19), index = points behind
const T = [
${top.map((t) => `[${Array.from(t.slice(0, deep)).join()}]`).join(",\n")}];
/** My chance to win when d behind (0 = level) with \`left\` rounds still to play. */
export function chance(left, d) {
  const u = U[left];
  if (d >= K[K.length - 1]) return u[K.length - 1] / 10000;
  let lo = 0, hi = K.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (K[m] <= d) lo = m; else hi = m; }
  return (u[lo] + ((u[hi] - u[lo]) * (d - K[lo])) / (K[hi] - K[lo])) / 10000;
}
export const bankFirst = (left, d, pot) => pot > d && pot <= (T[left][d] || 0);
`);
  }
}
