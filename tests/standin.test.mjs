// A computer that stands in for somebody who left an online room: the kit asks it even when it doesn't hold the dice.
// Played in the kit's own room loop: the engine still calls the seat a person, the room has a computer in it.
import test from "node:test";
import assert from "node:assert/strict";
import { canBankNow, game } from "../js/engine.mjs";
import "../js/exact.mjs";
import { createLocal } from "../js/online.js";
import { mulberry } from "../tools/sim.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** kinds: "human" = at the table, "left" = a computer stands in, "computer" = a computer from the start. */
function room(kinds, level, seed, rounds = 5) {
  const log = { errors: [], changes: 0 };
  const dealt = { ...game, setup: (n, o, rng, seats) => game.setup(n, o, rng, seats.map((s, i) => ({ ...s, kind: kinds[i] === "left" ? "human" : s.kind }))) };
  const r = createLocal({ game: dealt, seats: kinds.map((k) => (k === "left" ? "computer" : k)), options: { rounds, level }, botDelayMs: 0, rng: mulberry(seed), names: kinds.map((_, i) => "P" + i) });
  r.on("error", (e) => log.errors.push(e.message)); r.on("change", () => log.changes++);
  r.start();
  return { r, log };
}
const TABLES = [["human", "left"], ["human", "left", "computer"], ["human", "human", "left"], ["left", "human", "computer", "left"], ["human", "left", "left"], ["human", "human", "left", "left", "computer"]];

for (const level of ["easy", "medium", "hard", "exact"]) test(`people leave, whole rooms play on without an error: ${level}`, async () => {
  for (const [t, kinds] of TABLES.entries()) for (let g = 0; g < 3; g++) {
    const { r, log } = room(kinds, level, 50 * t + g + 1), here = kinds.flatMap((k, i) => (k === "human" ? [i] : []));
    for (let quiet = 0, last = ""; !game.isOver(r.state) && !log.errors.length && quiet < 400;) {
      const s = r.state, now = JSON.stringify([s.rid, s.banked]);
      quiet = now === last ? quiet + 1 : 0; last = now;
      const b = here.find((i) => canBankNow(s) && !s.banked[i] && s.pot >= 90 + 60 * i);
      if (b != null) r.act({ t: "bank", rid: s.rid }, b); else if (here.includes(s.roller)) r.act({ t: "roll" }, s.roller);
      await wait(0);
    }
    r.close();
    assert.deepEqual(log.errors, [], `${kinds}`);
    assert.ok(game.isOver(r.state), `${kinds}: stands still in round ${r.state.round}`);
  }
});

test("while a person holds the dice a stand-in that stays in makes no moves (each one would be a write)", async () => {
  for (const level of ["hard", "exact"]) {
    const { r, log } = room(["human", "left", "left"], level, 3);
    for (let k = 0; k < 400 && r.state.roller !== 0; k++) await wait(0);
    await wait(40);
    const n = log.changes; assert.equal(r.state.roller, 0); await wait(120);
    r.close();
    assert.deepEqual(log.errors, []); assert.equal(log.changes, n);
  }
});

test("staying in is for the person in that seat's stand-in only: it changes nothing, and a roll out of turn is still refused", () => {
  const s = game.setup(3, { rounds: 5, level: "hard" }, () => 0, [0, 1, 2].map((i) => ({ kind: "human", name: "P" + i })));
  const a = game.bot({ state: s }, 2), before = JSON.stringify(s);
  assert.equal(JSON.stringify(game.apply(s, 2, a)), before);
  assert.throws(() => game.apply(s, 2, { t: "roll" }), /not your roll/);
});
