// The Expert computer plays blind (docs/fair-expert-plan.md): its choice for a pot never depends on who else banks that pot,
// and nobody sees it early. Every check is also run on a planted fault and must catch it there.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as engine from "../js/engine.mjs";
import { decide, POLICIES } from "../js/bots.mjs";
import { chance, netChance } from "../js/exact.mjs";
import { mulberry } from "../tools/sim.mjs";

const { setup, canBankNow, game } = engine;
const copy = (s) => JSON.parse(JSON.stringify(s));
const people = (k) => (_, i) => (i < k ? { kind: "human", name: "P" + i } : { kind: "computer", name: "C" + i, level: "exact" });
const faces = (...d) => { const q = d.map((v) => (v - 0.5) / 6); return () => q.shift(); };
/** Planted fault: the old `answerBank`. After a person's bank the computers are asked again about the same pot. */
const peeking = { ...engine, apply(s, seat, a, rng) {
  const pot = s.pot, n = s.hist.length;
  engine.apply(s, seat, a, rng);
  if (a.t === "bank" && !s.over && s.hist.length === n) for (let i = 0; i < s.n; i++)
    if (s.kinds[i] === "computer" && !s.banked[i] && !(s.seal || []).includes(i) && (s.scores[i] + pot > s.scores[seat] || decide(s, i))) {
      if (s.seal) s.seal.push(i); else { s.scores[i] += pot; s.gains[i] = pot; s.banked[i] = true; s.ev.push({ t: "bank", seat: i, pot }); }
    }
  return s;
} };

/** What each computer ends up doing with the pot now on the table: seat -> banked it or not. */
function taken(E, s, acts, rng) {
  const t = copy(s), pot = s.pot, got = [];
  for (const [seat, a] of acts) { E.apply(t, seat === "roller" ? t.roller : seat, a, rng); got.push(...t.ev.filter((e) => e.t === "bank" && e.pot === pot && t.kinds[e.seat] === "computer").map((e) => e.seat)); if (t.round !== s.round || t.over) break; }
  return [...new Set(got)].sort().join();
}
/** Same table, same computers: nobody banks / one person banks / all of them bank. Counts the pots where a computer's choice differs. */
function peeks(E, games) {
  let differ = 0, pots = 0, banks = 0;
  for (let g = 0; g < games; g++) {
    const n = 2 + (g % 7), ppl = 1 + (g % Math.min(3, n - 1)), rng = mulberry(g + 1), me = mulberry(g + 99);
    const s = E.setup(n, { rounds: 5 }, rng, Array.from({ length: n }, people(ppl)));
    while (!s.over) {
      const ins = [...Array(ppl).keys()].filter((i) => !s.banked[i]), comps = s.kinds.some((k, i) => k === "computer" && !s.banked[i]);
      if (ins.length && comps && canBankNow(s)) {
        const dice = () => faces(1, 2), bank = (i) => [i, { t: "bank", rid: s.rid }], roll = ["roller", { t: "roll" }];
        const want = [[roll], [bank(ins[0]), roll], [...ins.map(bank), roll]].map((a) => taken(E, s, a, dice()));
        pots++; banks += want[0] !== ""; if (new Set(want).size > 1) differ++;
      }
      if (ins.length && canBankNow(s) && s.pot > 60 && me() < 0.2) E.apply(s, ins[0], { t: "bank", rid: s.rid }, rng);
      else E.apply(s, s.roller, { t: "roll" }, rng);
    }
  }
  return { differ, pots, banks };
}

test("a computer's choice is the same whether nobody, one person or everybody banks that pot (and the check catches a peek)", () => {
  const fair = peeks(engine, 210), planted = peeks(peeking, 40);
  assert.ok(fair.pots > 2000 && fair.banks > 200, `enough pots looked at: ${JSON.stringify(fair)}`);
  assert.equal(fair.differ, 0);
  assert.ok(planted.differ > 20, `a planted peek is caught: ${JSON.stringify(planted)}`);
});

/** Runs `games` with a spy in the Expert's place: how often is it asked while somebody has already banked the pot on the table? */
function askedLate(E, games) {
  const real = POLICIES.exact; let late = 0, asked = 0;
  POLICIES.exact = (s, me) => { asked++; if (s.seal || s.banked.some((b, i) => b && s.gains[i] === s.pot)) late++; return real(s, me); };
  try { peeks(E, games); } finally { POLICIES.exact = real; }
  return { late, asked };
}
test("the Expert is only ever asked before anybody's choice on that pot exists (and the check catches asking later)", () => {
  const ok = askedLate(engine, 70);
  assert.ok(ok.asked > 1000); assert.equal(ok.late, 0);
  assert.ok(askedLate(peeking, 40).late > 0);
});

/** Whole games seen through what the page and the room get: counts early sights of a computer's choice. */
function leaks(E, view, games) {
  let bad = 0;
  for (let g = 0; g < games; g++) {
    const n = 2 + (g % 7), ppl = 1 + (g % Math.min(3, n - 1)), rng = mulberry(g + 5), me = mulberry(g + 7), s = E.setup(n, { rounds: 5 }, rng, Array.from({ length: n }, people(ppl)));
    while (!s.over) {
      const v = view(s), txt = JSON.stringify(v), open = s.banked.some((b, i) => !b && s.kinds[i] === "human");
      if (/seal|salt/.test(txt)) bad++;
      if (open && canBankNow(s) && v.banked.some((b, i) => b && s.kinds[i] === "computer" && v.gains[i] === v.pot)) bad++;
      const i = s.banked.indexOf(false);
      if (i < ppl && canBankNow(s) && me() < 0.15) E.apply(s, i, { t: "bank", rid: s.rid }, rng); else E.apply(s, s.roller, { t: "roll" }, rng);
    }
  }
  return bad;
}
test("nobody sees a computer's choice while a person can still bank that pot, and the room never gets the seal", () => {
  assert.equal(leaks(engine, game.publicView, 140), 0);
  assert.ok(leaks(engine, (s) => s, 7) > 0, "planted: the whole state sent out");
  const shown = (s) => { const v = copy(game.publicView(s)); for (const i of s.seal || []) { v.banked[i] = true; v.gains[i] = s.pot; } return v; };
  assert.ok(leaks(engine, shown, 40) > 0, "planted: banks shown at once");
});

test("sealed banks are paid on the pot they were chosen for, then the dice go to the next player still in", () => {
  const s = setup(3, { rounds: 5 }, () => 0, [{ kind: "human", name: "A" }, { kind: "computer", name: "B", level: "exact" }, { kind: "human", name: "C" }]);
  Object.assign(s, { roll: 5, rid: 5, pot: 120, roller: 1, seal: [1] });
  const t = copy(s);
  engine.apply(t, 0, { t: "bank", rid: 5 });
  assert.deepEqual([t.scores, t.seal], [[120, 0, 0], [1]], "one person banked, another is still in: still sealed");
  engine.apply(t, 1, { t: "roll" }, faces(2, 3));
  assert.deepEqual(t.scores, [120, 120, 0]); assert.equal(t.pot, 125);
  assert.deepEqual(t.ev.slice(0, 2).map((e) => [e.t, e.seat]), [["bank", 1], ["roll", 2]], "the bank first, then the next player's roll");
  engine.apply(s, 0, { t: "bank", rid: 5 }); engine.apply(s, 2, { t: "bank", rid: 5 });
  assert.deepEqual([s.scores, s.round], [[120, 120, 120], 2], "everybody out: opened at once, the round is over without a roll");
});

test("a 7 after a sealed stay costs the computer the pot; a sealed bank is safe from it", () => {
  for (const [seal, want] of [[[], [0, 0]], [[1], [0, 200]]]) {
    const s = setup(2, { rounds: 5 }, () => 0, [0, 1].map((i) => people(1)(0, i)));
    Object.assign(s, { roll: 6, rid: 6, pot: 200, roller: 0, seal });
    engine.apply(s, 0, { t: "roll" }, faces(3, 4));
    assert.deepEqual(s.scores, want); assert.equal(s.round, 2); assert.ok(!("seal" in s));
  }
});

test("a computer standing in for a person who left chooses without looking at who banked this pot", () => {
  const s = setup(3, { rounds: 5, level: "exact" }, mulberry(2), [{ kind: "human" }, { kind: "human" }, { kind: "computer" }]);
  Object.assign(s, { roll: 7, rid: 7, roller: 0, scores: [40, 90, 10], seal: [] });
  for (let pot = 60; pot < 900; pot += 20) {
    s.pot = pot; s.banked = [false, false, false]; s.gains = [0, 0, 0]; s.scores[1] = 90; const a = game.bot({ state: s }, 0);
    s.banked[1] = true; s.gains[1] = pot; s.scores[1] = 90 + pot;
    assert.deepEqual(game.bot({ state: s }, 0), a);
    assert.equal(game.bot({ state: s }, 2).t, "roll", "a computer has chosen already");
  }
});

test("the Expert reads only what every player sees, and never touches the dice", () => {
  const open = new Set(["n", "roll", "round", "rid", "opts", "scores", "banked", "pot", "hist", "levels", "salt"]), rng = () => { throw new Error("used the dice"); };
  for (const n of [2, 3, 8]) for (const out of [false, true]) {
    const s = setup(n, {}, mulberry(n), Array.from({ length: n }, people(1)));
    Object.assign(s, { round: 4, roll: 6, rid: 30, pot: 150 }); s.scores[0] = 200; s.banked[0] = out;
    decide(new Proxy(s, { get(t, k) { assert.ok(open.has(k), "read " + String(k)); return t[k]; } }), 1, rng);
  }
});

test("2 players: it remembers the pot a 7 took from everybody in an earlier round, and a bank by anybody ends that reading", () => {
  const s = setup(2, { rounds: 10 }, () => 0, [0, 1].map((i) => people(1)(0, i)));
  Object.assign(s, { roll: 6, rid: 6, pot: 400, roller: 0, seal: [] });
  const at = (o) => chance({ ...s, roll: 3, rid: 9, pot: 20, ...o }, 1);
  assert.equal(at({}), 0, "nothing seen yet: it waits at level");
  engine.apply(s, 0, { t: "roll" }, faces(3, 4));
  assert.equal(s.hist[0].peak, 400);
  assert.equal(at({}), 1, "he let 400 go: it banks first at once");
  assert.equal(at({ scores: [70, 70] }), 0, "somebody has banked: no longer a pure waiter");
});

test("tables without an Expert carry nothing new", () => {
  const s = setup(3, {}, mulberry(3), [{ kind: "human" }, { kind: "computer", level: "hard" }, { kind: "computer", level: "easy" }]), rng = mulberry(4);
  while (!s.over) { engine.apply(s, s.roller, { t: "roll" }, rng); assert.ok(!("seal" in s) && !("salt" in s)); assert.equal(game.publicView(s), s); }
});

test("a game saved by the version before still plays on", () => {
  const s = setup(2, { rounds: 5 }, mulberry(3), [0, 1].map((i) => people(1)(0, i))), rng = mulberry(4); delete s.salt;
  while (!s.over) engine.apply(s, s.roller, { t: "roll" }, rng);
  assert.equal(s.hist.length, 5);
});

test("copies of the Expert don't move as one", () => {
  let split = 0, pots = 0;
  for (let g = 0; g < 30; g++) {
    const s = setup(6, { rounds: 10 }, mulberry(g), Array.from({ length: 6 }, people(0))), rng = mulberry(g + 50);
    while (!s.over) { engine.apply(s, s.roller, { t: "roll" }, rng); const b = s.ev.filter((e) => e.t === "bank").length; if (b) { pots++; split += b < 6; } }
  }
  assert.ok(split / pots > 0.5, `${split} of ${pots}`);
});

test("the page's network gives the trained network's answers", () => {
  for (const c of JSON.parse(readFileSync(new URL("fair-net-cases.json", import.meta.url)))) {
    // rebuild a history with the same number of banks and the same mean log pot for every rival
    const hist = Array.from({ length: c.round - 1 }, (_, r) => ({ g: c.nb.map((k, i) => (r < k ? Math.exp(c.lg[i] / k) : 0)) }));
    const p = netChance({ ...c, opts: { rounds: 20 }, hist }, c.me);
    assert.ok(Math.abs(p - c.p) < 0.003, `${JSON.stringify(c)}: ${p}`);
  }
});

test("2 players: the page's table gives the checked table's answers", () => {
  const cases = JSON.parse(readFileSync(new URL("fair-duel-cases.json", import.meta.url)));
  assert.ok(cases.length >= 200);
  for (const [left, lead, pot, out, p, rounds = 20, go] of cases) {
    const base = go == null ? 3000 : 0, hist = go == null ? [] : [{ g: [0, 0], bust: true, peak: 9 }, { g: [0, 0], bust: true, peak: go }];
    const got = chance({ n: 2, roll: 5, round: rounds - left, pot, opts: { rounds }, scores: [base + lead, base], banked: [false, !!out], hist }, 0);
    assert.ok(Math.abs(got - p) < 1e-6, `left ${left} lead ${lead} pot ${pot} out ${out}: ${got} instead of ${p}`);
  }
});
