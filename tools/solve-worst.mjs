// Exact 2-player Bank against a PERFECT rival: backward induction on the computer's chance to win.
//   node tools/solve-worst.mjs [M] [PM]     prints the computer's guaranteed win chance from 0-0 for both timings
//
// D = computer's score - rival's score. After every roll: the computer speaks first (js/engine.mjs computersDecide),
// the rival answers knowing it, and then, only with reply=true, the computer may bank on the same pot after a rival's bank
// (online rooms do this through game.bot; the offline app does not: there the computer has to roll first).
// The pot and D are cut off at PM and M. bound "lo" counts everything beyond as badly as possible for the computer,
// "hi" as well as possible, so the true value always lies between the two solves.

const pairs = (faces) => faces.flatMap((a) => faces.map((b) => [a, b]));
/** What the next roll can do after `r` rolls: [{p, add}|{p, dbl}|{p, bust}] */
export function outcomes(r, faces = [1, 2, 3, 4, 5, 6]) {
  const m = new Map(), all = pairs(faces);
  for (const [a, b] of all) {
    const sum = a + b;
    const k = r < 3 ? (sum === 7 ? "a70" : "a" + sum) : sum === 7 ? "bust" : a === b ? "dbl" : "a" + sum;
    m.set(k, (m.get(k) || 0) + 1);
  }
  let bust = 0, dbl = 0; const adds = [];
  for (const [k, c] of m) { const p = c / all.length; if (k === "bust") bust = p; else if (k === "dbl") dbl = p; else adds.push([+k.slice(1), p]); }
  return { bust, dbl, adds };
}
const BUST_ONLY = { bust: 1, dbl: 0, adds: [] };

/** One round: Vn[D+M] = value once this round is over -> the value at its start, same indexing. */
function solveRound(Vn, { M, PM, reply, early = true, faces, maxRolls = 0, bound = "lo", policy = null, left = 0 }) {
  const W = 2 * M + 1, hi = bound === "hi";
  // policy(left, rivalBanked, D, roll, pot) fixes the computer's side to a given player; the rival still takes the worst for it.
  // Only the lower bound exists then, and everything past the cutoff is asked of that player too.
  if (policy && (hi || !reply || maxRolls)) throw new Error("a fixed player needs reply, bound lo and no roll cap");
  const says = (alone, D, r, P) => policy(left, alone, D, r, P);
  // alone past the cutoff: bank if it says so; else one more roll (5 in 6), counted only if it then banks in front
  const aloneFar = (D, r, P) => (says(true, D, r, P) ? vn(D + P) : D + P >= 0 && says(true, D, r + 1, P + 3) ? (5 / 6) * vn(D + P + 3) : 0);
  const vn = (D) => (D > M ? (hi ? 1 : Vn[W - 1]) : D < -M ? (hi ? Vn[0] : 0) : Vn[D + M]);
  // one player alone, D outside the table: the nearest row, or what that player can always do (bank now / after one more roll)
  const mine = (T, D, P, S, now) => (D > M ? (hi ? 1 : T[(W - 1) * S + P]) : D < -M ? (hi ? T[P] : now ? vn(D + P) : (5 / 6) * vn(D + P + 3)) : T[(D + M) * S + P]);
  const theirs = (T, D, P, S) => (D > M ? (hi ? vn(D - P) : T[(W - 1) * S + P]) : D < -M ? (hi ? T[P] : 0) : T[(D + M) * S + P]);
  const last = maxRolls || 3;
  let up = null;                                     // tables one roll later
  for (let r = last; r >= 1; r--) {
    const loop = !maxRolls && r === last;            // "roll 3 or later": the same table feeds itself from bigger pots
    const o = maxRolls && r === last ? BUST_ONLY : outcomes(r, faces);
    const top = r <= 3 && !loop ? 70 * r : PM, S = top + 1, can = early || r >= 3;
    const A = new Float64Array(W * S), F = new Float64Array(W * S), R = new Float64Array(W * S), B = new Float64Array(W * S);
    const src = loop ? { A, R, B, S, top } : up;
    // Pots beyond the cutoff, from strategies that always exist there:
    //   computer alone: it can bank now. Rival alone: the rival can bank now.
    //   both in: the rival can wait and copy any bank (D stays), so never better than Vn[D]; the computer can wait and copy
    //   too (reply), or wait and roll exactly once more after a rival's bank (no reply: 5/6 of Vn[D]).
    const r2 = loop ? r : r + 1;                     // the roll number those pots are reached at
    const beyond = (T, i, q) => (policy && T === src.A ? aloneFar(i - M, r2, q)
      : policy && T === src.B ? (says(false, i - M, r2, q) ? 0 : Math.min(Vn[i], aloneFar(i - M - q, r2, q))) : T === src.A ? (hi ? 1 : vn(i - M + q)) : T === src.R ? (hi ? vn(i - M - q) : 0) : hi || reply ? Vn[i] : (5 / 6) * Vn[i]);
    const roll = (T, i, P, v0) => {                  // expected value of rolling on, D fixed
      let v = o.bust * v0;
      const at = (q) => (q > src.top ? beyond(T, i, q) : T[i * src.S + q]);
      if (o.dbl) v += o.dbl * at(2 * P);
      for (const [a, p] of o.adds) v += p * at(P + a);
      return v;
    };
    for (let i = 0; i < W; i++) {
      const D = i - M;
      for (let P = top; P >= 1; P--) {
        const f = roll(src && src.A, i, P, Vn[i]), k = i * S + P;
        F[k] = f; A[k] = !can ? f : policy ? (says(true, D, r, P) ? vn(D + P) : f) : Math.max(vn(D + P), f);
        const g = roll(src && src.R, i, P, Vn[i]);
        R[k] = can ? Math.min(vn(D - P), g) : g;
      }
    }
    for (let i = 0; i < W; i++) {
      const D = i - M;
      for (let P = top; P >= 1; P--) {
        let wait = roll(src && src.B, i, P, Vn[i]);
        if (can) wait = Math.min(wait, policy && D - P < -M ? aloneFar(D - P, r, P) : mine(reply ? A : F, D - P, P, S, reply));
        B[i * S + P] = !can ? wait : policy ? (says(false, D, r, P) ? theirs(R, D + P, P, S) : wait) : Math.max(wait, theirs(R, D + P, P, S));
      }
    }
    up = { A, R, B, S, top };
  }
  const o = outcomes(0, faces), out = new Float64Array(W);
  for (let i = 0; i < W; i++) for (const [a, p] of o.adds) out[i] += p * up.B[i * up.S + a];
  return out;
}

/** V[left][D+M], left = rounds still to play. */
export function solveWorst({ rounds, M, PM, ...cfg }) {
  const V = [Float64Array.from({ length: 2 * M + 1 }, (_, i) => (i > M ? 1 : i === M ? 0.5 : 0))];
  for (let k = 1; k <= rounds; k++) V.push(solveRound(V[k - 1], { M, PM, left: k - 1, ...cfg }));
  return V;
}

if (process.argv[1] && process.argv[1].endsWith("solve-worst.mjs")) {
  const M = +(process.argv[2] || 800), PM = +(process.argv[3] || 1600);
  for (const reply of [false, true]) for (const early of [true, false]) {
    const t = Date.now();
    const lo = solveWorst({ rounds: 20, M, PM, reply, early, bound: "lo" }), hi = solveWorst({ rounds: 20, M, PM, reply, early, bound: "hi" });
    console.log(`reply=${reply} early=${early}  (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    for (const L of [1, 2, 5, 10, 15, 20]) console.log(`  ${String(L).padStart(2)} rounds: ` + [-100, -1, 0, 1, 50, 200, 400].map((D) => `D=${D} [${lo[L][D + M].toFixed(4)}, ${hi[L][D + M].toFixed(4)}]`).join("  "));
  }
}
