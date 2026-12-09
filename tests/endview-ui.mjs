// End of a game (Tim, 2026-12-09): "Once a game finishes, the user wants to be able to see how everything
// went ... or just have a picture of the board". A real 4-player game (you + 3 Medium computers, 5 rounds,
// played by the real engine) saved in its last round just after you bank; the computers finish it in the
// page. Then: the results sheet shows; "See the board" puts it away and the table (every seat, the dice and
// the pot) is in view with nothing on top; a "Game over · <result> · Show result" bar is on screen;
// "Show result" brings the sheet back (Play again, New setup). WebKit 393x659 (phone), Chromium 1280x800 (laptop).
//   node tests/endview-ui.mjs [url] [--shots dir]      (no url: serves this folder itself)
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { setup, apply, toAct, bot, canBankNow, clone } from '../js/engine.mjs';
const pw = createRequire(join(homedir(), '.claude/tools/') + 'x.js')('playwright');

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
let url = args.find((a) => a.startsWith('http')), server = null;
if (!url) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  server = createServer(async (rq, rs) => {
    let p = decodeURIComponent(rq.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    try { const d = await readFile(join(ROOT, p)); rs.writeHead(200, { 'Content-Type': T[extname(p)] || 'application/octet-stream' }); rs.end(d); } catch { rs.writeHead(404); rs.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
}
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };

// ---- fixture: you bank on roll 3 every round; the computers decide with the real bots
let seed = 7; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const seats = [{ kind: 'human', name: 'You' }].concat(['Ava', 'Ben', 'Cleo'].map((name) => ({ kind: 'computer', name, level: 'medium' })));
let s = setup(4, { rounds: 5 }, rng, seats);
for (let k = 0; k < 5000 && !s.over; k++) {
  if (s.round === s.opts.rounds && s.banked[0]) break;            // saved here: the computers end it in the page
  if (!s.banked[0] && canBankNow(s) && s.roll >= 3) { s = apply(clone(s), 0, { t: 'bank', rid: s.rid }, rng); continue; }
  const r = s.roller;
  s = apply(clone(s), r, s.kinds[r] === 'computer' ? bot({ state: s }, r, rng) : { t: 'roll' }, rng);
}
check(!s.over && s.round === 5 && s.banked[0], 'fixture: last round, you have banked');
const saved = JSON.stringify({ s, here: [0], level: 'medium', tutorial: false, daily: false, gid: 'endview', recorded: false, kind: 'computer', real: false, mode: 'local', undo: [] });

const LOOK = () => {
  const sh = document.querySelector('.sheet-back');
  const parts = [...document.querySelectorAll('.seat, #pot, #d1, #d2')].filter((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.width > 0 && b.top < innerHeight && b.bottom > 0 && !e.closest('.sheet-back'); });
  const covered = parts.filter((e) => { const b = e.getBoundingClientRect(); const x = b.left + b.width / 2, y = Math.max(0, b.top) + Math.min(b.height / 2, 14); const hit = document.elementFromPoint(x, y); return !hit || !e.contains(hit); }).length;
  const bar = document.querySelector('.endbar');
  const bb = bar && bar.getBoundingClientRect();
  return { sheet: !!sh && !!sh.querySelector('[data-act=again]'), over: (document.getElementById('phase') || {}).textContent === 'Game over', parts: parts.length, covered, bar: bar ? bar.textContent.replace(/\s+/g, ' ').trim() : '',
    barOn: !!bb && bb.height > 0 && bb.top >= 0 && bb.bottom <= innerHeight + 1 && document.elementFromPoint(bb.left + bb.width / 2, bb.top + bb.height / 2)?.closest('.endbar') === bar,
    scrollW: document.scrollingElement.scrollWidth - innerWidth };
};

for (const [label, engine, vp] of [['phone 393x659', 'webkit', { width: 393, height: 659 }], ['laptop 1280x800', 'chromium', { width: 1280, height: 800 }]]) {
  const browser = await pw[engine].launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: vp.width < 900 });
  await ctx.addInitScript((v) => { try { if (!sessionStorage.getItem('s')) { localStorage.setItem('bank:game', v); localStorage.setItem('bank:settings', JSON.stringify({ speed: 'fast', pace: 'auto' })); sessionStorage.setItem('s', '1'); } } catch (e) {} }, saved);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => { if (window.COACH && COACH.closeOffer) COACH.closeOffer(); document.querySelectorAll('.coach-offer').forEach((e) => e.remove()); });
  await page.waitForSelector('.sheet-back [data-act=again]', { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(500);
  const a = await page.evaluate(LOOK);
  check(a.sheet && a.over, `${label}: game finished, results sheet shows`);
  if (shots) await page.screenshot({ path: join(shots, `${vp.width}-1-result.png`) });
  const see = page.locator('.sheet-back [data-act=seeboard]');
  check(await see.count() === 1, `${label}: "See the board" on the results sheet`);
  if (await see.count()) {
    await see.click(); await page.waitForTimeout(500);
    const b = await page.evaluate(LOOK);
    check(!b.sheet && b.parts >= 7 && b.covered === 0, `${label}: table uncovered (${b.covered}/${b.parts} covered, sheet ${b.sheet})`);
    check(/Game over/.test(b.bar) && /Show result/.test(b.bar) && b.barOn, `${label}: Game over bar on screen ("${b.bar}")`);
    check(b.scrollW <= 0, `${label}: no sideways scroll`);
    if (shots) await page.screenshot({ path: join(shots, `${vp.width}-2-board.png`) });
    await page.locator('.endbar [data-act=results]').click(); await page.waitForTimeout(500);
    const c = await page.evaluate(LOOK);
    check(c.sheet && await page.locator('.sheet-back [data-act=newsetup]').count() === 1, `${label}: Show result brings the sheet back (Play again, New setup)`);
  }
  check(!errors.length, `${label}: no console errors ${errors.join(' | ')}`);
  await browser.close();
}
if (server) server.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
