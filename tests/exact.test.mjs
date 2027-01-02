// The exact 2-player computer (js/exact.mjs, Expert in the app). docs/exact-computer-plan.md has the proof and the bars.
import test from "node:test";
import assert from "node:assert/strict";
import { solveWorst } from "../tools/solve-worst.mjs";
import { brute, bruteLevel } from "./brute.mjs";
import { setup, apply, game } from "../js/engine.mjs";
import { decide, POLICIES } from "../js/bots.mjs";
import { rollOn } from "../js/exact.mjs";
import { chance } from "../js/exact-table.mjs";
import { mulberry } from "../tools/sim.mjs";
import { match } from "./arena2p.mjs";

const seats = (level) => [{ kind: "computer", name: "Ava", level }, { kind: "human", name: "You" }];
const at = (o, level = "exact") => Object.assign(setup(2, {}, () => 0, seats(level)), { roll: 5, rid: 5, pot: 120, roller: 1 }, o);
const faces = (...d) => { const q = d.map((v) => (v - 0.5) / 6); return () => q.shift(); };

test("the worst-case solver agrees with brute force over the real engine on a small game", () => {
  for (const [rounds, maxRolls, f, M, Ds] of [[1, 5, [1, 3, 6], 900, [-60, 0, 5, 150]], [2, 4, [1, 6], 900, [-9, 0, 3, 40]]])
    for (const reply of [false, true]) for (const early of [true, false]) {
      const V = solveWorst({ rounds, M, PM: 900, maxRolls, faces: f, reply, early })[rounds];
      for (const D of Ds) {
        const b = brute({ rounds, cap: maxRolls, faces: f, reply, early, D });
        assert.ok(Math.abs(V[D + M] - b) < 1e-9, `rounds=${rounds} reply=${reply} early=${early} D=${D}: solver ${V[D + M]} brute ${b}`);
      }
    }
});

// The player itself, not the solver's own choices: js/exact.mjs decides, the rival does whatever is worst for it.
const shipped = (rounds) => (left, rivalBanked, D, roll, pot) => decide({ n: 2, round: rounds - left, roll, pot, opts: { rounds }, scores: [5000 + D, 5000], banked: [false, rivalBanked], levels: ["exact", ""] }, 0);

test("the shipped player holds at least half from level and everything from ahead, against the worst rival", () => {
  // M = 140: the biggest pot after 2 rolls, where it always rolls on, so those pots must be inside the table
  const rounds = 20, M = 140, V = solveWorst({ rounds, M, PM: 200, reply: true, policy: shipped(rounds) });
  for (let k = 1; k <= rounds; k++) {
    assert.ok(V[k][M] >= 0.5 - 1e-9, `${k} rounds, level: ${V[k][M]}`);
    for (let D = 1; D <= 60; D++) assert.ok(V[k][M + D] >= 1 - 1e-9, `${k} rounds, ${D} ahead: ${V[k][M + D]}`);
  }
});

test("the winning rule holds at any pot: never first from level or ahead, copies a bank when ahead, never settles for level", () => {
  // the solve above only reaches pots of a few hundred; these three answers are all the proof needs, so check them far past that
  for (let pot = 1; pot < 3e5; pot = pot < 3000 ? pot + 1 : Math.ceil(pot * 1.01)) for (const lead of [0, 1, 7, 60, 900]) for (const left of [0, 1, 19]) {
    const say = (banked) => shipped(20)(left, banked, lead - (banked ? pot : 0), 4 + (pot % 9), pot);
    assert.equal(say(false), false, `pot ${pot}, ${lead} ahead: waits`);
    assert.equal(say(true), lead > 0, `pot ${pot}, ${lead} ahead, after the rival's bank`);
  }
});

test("the same through the real engine, its answers to a bank included, on a small game", () => {
  for (const D of [0, 1, 40]) {
    const v = bruteLevel({ level: "exact", rounds: 2, cap: 5, faces: [1, 3, 6], D });
    assert.ok(v >= (D ? 1 : 0.5) - 1e-9, `${D} ahead: ${v}`);
  }
});

test("exact: answers a bank on the same pot when that keeps it ahead or level counts as not enough", () => {
  let s = at({ scores: [300, 250] });
  apply(s, 1, { t: "bank", rid: 5 });
  assert.deepEqual(s.scores, [420, 370], "ahead: copies the bank, the lead stays 50");
  assert.equal(s.round, 2, "both banked: the round is over");
  s = at({ scores: [200, 200] });
  apply(s, 1, { t: "bank", rid: 5 });
  assert.deepEqual(s.scores, [200, 320], "level: does not settle for a tie");
  apply(s, 0, { t: "roll" }, faces(1, 2));
  assert.deepEqual(s.scores, [323, 320], "one more roll, then it banks in front");
});

test("the other levels still can't answer a bank, and the level is refused until its file is loaded", () => {
  for (const level of ["easy", "medium", "hard"]) {
    const s = at({ scores: [300, 250], pot: 500 }, level);
    apply(s, 1, { t: "bank", rid: 5 });
    assert.deepEqual(s.banked, [false, true], level);
  }
  const keep = POLICIES.exact;
  delete POLICIES.exact;
  try {
    assert.equal(setup(2, {}, () => 0, seats("exact")).levels[0], "medium");
    // online rooms give the level only as an option (js/app.mjs createRoom), never on the seat
    for (const level of ["exact", "nonsense"]) assert.equal(setup(2, { level }, () => 0, seats()).levels[0], "medium", `option ${level}`);
    assert.equal(setup(2, { level: "hard" }, () => 0, seats()).levels[0], "hard");
    assert.equal(typeof decide(at({ levels: ["exact", "medium"] }), 0), "boolean", "a saved game still plays");
  } finally { POLICIES.exact = keep; }
  assert.equal(setup(2, { level: "exact" }, () => 0, seats()).levels[0], "exact", "loaded: the option works");
});

test("exact never banks first unless it is behind, and never loses a lead", () => {
  for (let g = 0; g < 400; g++) {
    const rng = mulberry(g + 1), s = setup(2, { rounds: 10 }, rng, seats("exact"));
    let ahead = false;
    while (!s.over) {
      const before = s.scores[0] - s.scores[1], open = !s.banked[1];
      if (!s.banked[1] && s.pot > 0 && rng() < 0.15) apply(s, 1, { t: "bank", rid: s.rid });
      else apply(s, s.roller, { t: "roll" }, rng);
      if (open && s.ev.some((e) => e.t === "bank" && e.seat === 0) && s.ev[0].t === "roll") assert.ok(before < 0, "banked first only from behind");
      if (s.roll === 0 || s.over) { const d = s.scores[0] - s.scores[1]; if (ahead) assert.ok(d > 0, `game ${g}: lost a lead`); ahead = d > 0; }
    }
  }
});

test("exact reads only what every player sees, and never touches the dice", () => {
  const open = new Set(["n", "roll", "round", "opts", "scores", "banked", "pot", "levels"]);
  const rng = () => { throw new Error("used the dice"); };
  for (const o of [{ scores: [300, 250] }, { scores: [100, 190] }, { scores: [100, 190], banked: [false, true] }, { scores: [100, 400], banked: [false, true], round: 20 }]) {
    const s = new Proxy(at(o), { get(t, k) { assert.ok(open.has(k), "read " + String(k)); return t[k]; } });
    decide(s, 0, rng);
  }
});

test("exact: online asks again through bot() and gets the same answer", () => {
  for (const [scores, want] of [[[300, 370], "bank"], [[100, 220], "roll"]]) {      // the rival has just banked 120
    const s = at({ scores, roller: 0, banked: [false, true] });
    assert.equal(game.bot({ state: s }, 0).t, want);
    assert.equal(decide(s, 0), want === "bank");
  }
});

test("catching up: the last-round odds are right by hand", () => {
  // 10 behind with 10 in the pot and no rounds left: one more roll wins unless it is a 7
  assert.ok(Math.abs(rollOn(0, 10, 10) - 5 / 6) < 1e-12);
  // 15 behind, pot 10: +6 or more or doubles wins at once (4+4+4+2+2 and 6 of 36); +3 +4 +5 (8 of 36) need one more good roll
  assert.ok(Math.abs(rollOn(0, 15, 10) - (22 / 36 + (8 / 36) * (5 / 6))) < 1e-12);
  assert.equal(chance(0, 0), 0.5); assert.equal(chance(0, 1), 0);
});

test("solved chance = simulated chance (small read; the counted one is in the plan)", () => {
  for (const [rounds, start] of [[20, 0], [10, -50], [10, -200], [2, -100]]) {
    const m = match("exact", "model", 2000, { rounds, start, seed: 3 }), v = chance(rounds, -start);
    assert.ok(Math.abs(m.share - v) < 3.5 * m.se, `${rounds} rounds, start ${start}: solved ${v.toFixed(3)}, simulated ${m.share.toFixed(3)} +- ${m.se.toFixed(3)}`);
  }
});
