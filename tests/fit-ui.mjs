// Can you see the whole table? (fit pass 2026-11-27)
//   node tests/fit-ui.mjs <url> [--shots dir]
// Three games, built with the real engine and loaded as a saved game:
//   crowded8  = pass-and-play, 8 people with 14-letter names, round 17 of 20, 4-digit scores and pot, half banked
//   comp8     = you (long name) + 7 computers, late game, some banked
//   early4    = you + 3 computers, round 1, first roll
// at iPhone 393x659, iPhone SE 320x568, phone sideways 659x393 (WebKit) and laptop 1280x800, 1440x900 (Chromium).
// Checks: nothing below the tab bar / no page scroll, every seat on screen, the pot and scores big,
// banked gains + round counter >= 12 px, names identifiable (>= 6 letters showing), the bank buttons'
// names readable, tap targets >= 36 px, no sideways scroll, no console errors.
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { setup } from '../js/engine.mjs';
const require = createRequire(join(homedir(), '.claude/tools/') + 'x.js');
const pw = require('playwright');

const args = process.argv.slice(2);
const url = (args.find(a => a.startsWith('http')) || 'http://127.0.0.1:8761/').replace(/[#?].*$/, '');
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };

const SIZES = [
  ['393x659', 'webkit', { width: 393, height: 659 }, true],
  ['320x568', 'webkit', { width: 320, height: 568 }, true],
  ['659x393', 'webkit', { width: 659, height: 393 }, true],
  ['1280x800', 'chromium', { width: 1280, height: 800 }, false],
  ['1440x900', 'chromium', { width: 1440, height: 900 }, false],
];

const LONG = ['Bartholomew Jr', 'Maximilian Ros', 'Christopher Ln', 'Alexandria Kay', 'Jacqueline Moo', 'Montgomery Fox', 'Evangeline Sky', 'Fitzgerald Ray'];
function late(s, banked) {
  s.round = 17; s.roll = 6; s.pot = 1284; s.dice = [4, 4]; s.rid = 99;
  s.scores = [3420, 2875, 4110, 1960, 3385, 2540, 3990, 2215].slice(0, s.n);
  s.banked = s.scores.map((_, i) => banked.includes(i));
  s.gains = s.banked.map((b, i) => (b ? [412, 0, 655, 0, 318, 0, 0, 540][i] || 300 : 0));
  s.hist = Array.from({ length: 16 }, (_, r) => ({ g: s.scores.map((v) => Math.round(v / 17)), bust: r % 3 === 0 }));
  s.roller = 1; s.starter = 0;
  return s;
}
const GAMES = {
  crowded8: () => {
    const seats = LONG.map((name) => ({ kind: 'human', name }));
    const s = late(setup(8, { rounds: 20 }, Math.random, seats), [0, 2, 4, 7]);
    return { s, here: [0, 1, 2, 3, 4, 5, 6, 7], level: 'medium', tutorial: false, daily: false, gid: 'fit8', recorded: false, kind: 'friends', real: false };
  },
  comp8: () => {
    const seats = [{ kind: 'human', name: 'Christopher Ln' }].concat(['Ava', 'Ben', 'Cleo', 'Dev', 'Esme', 'Finn', 'Gus'].map((name) => ({ kind: 'computer', name, level: 'hard' })));
    const s = late(setup(8, { rounds: 20 }, Math.random, seats), [2, 4, 7]);
    return { s, here: [0], level: 'hard', tutorial: false, daily: false, gid: 'fitc8', recorded: false, kind: 'computer', real: false };
  },
  early4: () => {
    const seats = [{ kind: 'human', name: 'You' }].concat(['Ava', 'Ben', 'Cleo'].map((name) => ({ kind: 'computer', name, level: 'medium' })));
    const s = setup(4, { rounds: 20 }, Math.random, seats); s.roller = 0; s.starter = 0;
    return { s, here: [0], level: 'medium', tutorial: false, daily: false, gid: 'fit4', recorded: false, kind: 'computer', real: false };
  },
};

const MEASURE = () => {
  const r = (el) => el && el.getBoundingClientRect();
  const fs = (el) => el ? parseFloat(getComputedStyle(el).fontSize) : 0;
  const vh = innerHeight, vw = innerWidth;
  const tabs = r(document.querySelector('nav.tabs'));
  const bottomLimit = vw >= 900 ? vh : tabs.top;
  const seats = [...document.querySelectorAll('.seat')];
  const nameShown = (el) => {   // letters actually visible in an ellipsised name
    const t = el.textContent; if (el.scrollWidth <= el.clientWidth + 1) return Math.max(6, t.length);   // whole name shows (short names count as fine)
    return Math.floor(t.length * (el.clientWidth / el.scrollWidth)) - 1;   // minus the ellipsis
  };
  const hitOk = (el) => {   // a 36 px square around the centre lands on the button
    if (!el || el.hidden || !el.offsetParent) return true;
    const b = r(el), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    return [[-17, 0], [17, 0], [0, -17], [0, 17]].every(([dx, dy]) => { const h = document.elementFromPoint(cx + dx, cy + dy); return h && (h === el || el.contains(h)); });
  };
  const actions = r(document.querySelector('#actions'));
  return {
    pageScroll: document.scrollingElement.scrollHeight - vh,
    sideScroll: document.scrollingElement.scrollWidth - vw,
    actionsBottom: actions.bottom, bottomLimit,
    seatsOffscreen: seats.filter((s) => r(s).bottom > bottomLimit + 0.5 || r(s).right > vw + 0.5).length,
    seatCount: seats.length,
    pot: fs(document.querySelector('.potnum')),
    score: Math.min(...seats.map((s) => fs(s.querySelector('.sc')))),
    status: Math.min(...seats.map((s) => fs(s.querySelector('.st')))),
    round: fs(document.querySelector('.rnd')),
    phaseSmall: fs(document.querySelector('.phase small')),
    seatName: Math.min(...seats.map((s) => fs(s.querySelector('.nmt')))),
    nameLetters: Math.min(...seats.map((s) => nameShown(s.querySelector('.nmt')))),
    scoreCut: seats.filter((s) => ['.sc', '.st'].some((q) => { const e = s.querySelector(q); return r(e).right > r(s).right - 1 || (q === '.st' && r(e).left < r(s.querySelector('.sc')).right); }) || s.querySelector('.sc').scrollWidth > s.querySelector('.sc').clientWidth + 1).length,
    bankName: Math.min(99, ...[...document.querySelectorAll('.bank-sm span')].map(fs)),
    bankLetters: Math.min(99, ...[...document.querySelectorAll('.bank-sm span')].map(nameShown)),
    bankLabel: Math.min(99, ...[...document.querySelectorAll('.bank-sm b')].map(fs)),
    bankBtn: Math.min(99, ...[...document.querySelectorAll('.actions .btn')].map((b) => r(b).height)),
    smallTaps: [...document.querySelectorAll('.topbar button')].filter((b) => !hitOk(b)).map((b) => b.dataset.act),
    btnsOff: [...document.querySelectorAll('.actions .btn')].filter((b) => { const q = r(b); return q.right > vw + 0.5 || q.left < -0.5 || q.bottom > bottomLimit + 0.5; }).length,
    sideTable: (() => { const w = document.querySelector('#side .tablewrap'); return w && w.offsetParent ? w.scrollWidth - w.clientWidth : 0; })(),
    sideNames: (() => { const h = [...document.querySelectorAll('#side thead .nmc')]; return h.length ? Math.min(...h.map(nameShown)) : 99; })(),
    feltClip: (() => { const f = r(document.querySelector('#felt')); return ['#d1', '#pot'].filter((s) => { const q = r(document.querySelector(s)); return q.top < f.top - 0.5 || q.bottom > f.bottom + 0.5; }).length; })(),
    feltH: r(document.querySelector('#felt')).height,
    diceSize: r(document.querySelector('#d1')).width,
  };
};

for (const [label, engine, vp, mobile] of SIZES) {
  const browser = await pw[engine].launch();
  for (const [gname, make] of Object.entries(GAMES)) {
    const ctx = await browser.newContext({ viewport: vp, isMobile: mobile && engine !== 'webkit' ? true : undefined, hasTouch: mobile });
    const saved = JSON.stringify(make());
    await ctx.addInitScript((g) => {
      try {
        localStorage.setItem('bank:game', g);
        localStorage.setItem('bank:settings', JSON.stringify({ pace: 'wait' }));
      } catch (e) { /* ignore */ }
    }, saved);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('.seat');
    await page.waitForTimeout(500);
    const m = await page.evaluate(MEASURE);
    const tag = `${label} ${gname}`;
    if (shots) await page.screenshot({ path: join(shots, `${gname}-${label}.png`) });
    check(m.pageScroll <= 0 && m.sideScroll <= 0, `${tag}: no page scroll (down ${m.pageScroll}, sideways ${m.sideScroll})`);
    check(m.actionsBottom <= m.bottomLimit + 0.5 && m.seatsOffscreen === 0, `${tag}: all ${m.seatCount} seats and the buttons above the tab bar (buttons end ${Math.round(m.actionsBottom)} / ${Math.round(m.bottomLimit)}, seats off ${m.seatsOffscreen})`);
    check(m.pot >= 44, `${tag}: pot number big (${m.pot}px >= 44)`);
    check(m.score >= 16 && m.scoreCut === 0, `${tag}: scores big and whole (${m.score}px >= 16, cut ${m.scoreCut})`);
    check(m.status >= 12, `${tag}: banked gain / in / rolling >= 12px (${m.status}px)`);
    check(m.round >= 12 && m.phaseSmall >= 12, `${tag}: round counter and "7 = +70" line >= 12px (${m.round}px, ${m.phaseSmall}px)`);
    check(m.seatName >= 11 && m.nameLetters >= 6, `${tag}: seat names readable (${m.seatName}px, >= 6 letters: ${m.nameLetters})`);
    if (gname === 'crowded8') check(m.bankName >= 12 && m.bankLetters >= 6 && m.bankLabel >= 12, `${tag}: bank buttons say whose (${m.bankName}px, ${m.bankLetters} letters, BANK ${m.bankLabel}px)`);
    check(m.bankBtn >= 44, `${tag}: action buttons >= 44px tall (${Math.round(m.bankBtn)})`);
    check(m.smallTaps.length === 0, `${tag}: top bar buttons have a 36px tap area (${m.smallTaps.join(', ') || 'ok'})`);
    check(m.btnsOff === 0, `${tag}: every bank / roll button fully on screen (${m.btnsOff} off)`);
    check(m.feltClip === 0, `${tag}: dice and pot inside the table (${m.feltClip} clipped, table ${Math.round(m.feltH)}px)`);
    if (!mobile) check(m.sideTable <= 1 && m.sideNames >= 4, `${tag}: score sheet shows every column (sideways ${m.sideTable}px, >= 4 letters of each name: ${m.sideNames})`);
    check(m.diceSize >= 34, `${tag}: dice >= 34px (${Math.round(m.diceSize)})`);
    check(errors.length === 0, `${tag}: no console errors ${errors.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
