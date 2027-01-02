// Challenge games + game log, headless: node tests/challenge-ui.mjs <url> [shotDir] [level, default easy; exact = Expert]
// KIT = the folder of the _profile kit when it isn't next to this repo (a worktree)
import { pathToFileURL } from 'node:url';
const { check } = await import(process.env.KIT ? pathToFileURL(process.env.KIT + '/tools/challenge-check.mjs').href : '../../_profile/tools/challenge-check.mjs');
const level = process.argv[4] || 'easy';
const noThanks = async (p) => { const no = p.getByText('No thanks', { exact: true }); if (await no.isVisible().catch(() => false)) await no.click(); };
// one tap on screen: bank at 60 or more, else roll (or skip to the round's end)
const tap = (p) => p.evaluate(() => {
  const A = window.BankApp, s = A.G && A.G.s; if (!s || s.over) return true; if (A.busy) return false;
  const b = document.querySelector('[data-act=bank]:not(:disabled)'), r = document.querySelector('[data-act=roll]:not(:disabled), [data-act=skip]:not(:disabled)');
  if (b && s.pot >= 60) b.click(); else if (r) r.click(); return false;
});
await check({
  game: 'bank', url: process.argv[2], out: process.argv[3],
  init: { content: `try { if (!localStorage.getItem('bank:settings')) localStorage.setItem('bank:settings', JSON.stringify({ rounds: 5, speed: 'fast', computers: 3, level: '${level}' })); } catch (e) {}` },
  ready: async (p) => { await p.waitForTimeout(400); await noThanks(p); },
  start: async (p) => { await p.waitForTimeout(300); await noThanks(p); await p.click('[data-act="start"]'); await p.waitForTimeout(300);
    const on = await p.evaluate(() => BankApp.G.s.levels.slice(1).join()); if (on !== [level, level, level].join()) throw new Error('the computers play ' + on); },
  move: async (p) => { for (let i = 0; i < 12; i++) { await tap(p); await p.waitForTimeout(120); } },
  resume: async () => {},
  leave: async (p) => { await p.click('#tabs [data-tab="settings"]'); await p.click('#v-settings [data-act="quit"]'); },
  home: async (p) => { await p.click('#tabs [data-tab="play"]'); await p.waitForTimeout(300); },
  lost: () => localStorage.removeItem('bank:game'),
  finish: async (p) => { await p.click('#tabs [data-tab="play"]'); for (let i = 0; i < 900; i++) { if (await tap(p)) return; await p.waitForTimeout(90); } },
  finishMs: 8000, need: ['n', 'f', 'k', 'l', 'v', 'o', 'sc', 'os'], x: ['best', 'lost', 'top', 'place'],
  verify: (g, p) => p.evaluate((g) => { const s = BankApp.G.s, t = s.scores; return g.sc === t[0] && g.k === 5 && g.n === 4 && g.x.best === Math.max(...s.hist.map((h) => h.g[0])) && (g.x.place === 1) === (g.r !== 'l') ? true : JSON.stringify(t); }, g),
});