# Bank: session log

## 2026-10-27: site built from nothing (builder for the portfolio manager, "improve" wave)
- **Asked:** a real Bank game site (Tim: "start building every single improvement you can think of after your competitor analysis"; online only on the existing Firebase within the free-plan guard).
- **Built:** new repo TimothyHadfield/bank on Pages. Rules engine (rulebook default, the old "no bank before roll 3" as an option); 2-8 players, vs computers or pass-and-play; Easy / Medium (the Bank_Pro_AI PPO net ported to JS) / Hard; table look (_table), sounds (_fx), rules sheet + 10-step guided game (_coach), My stats + Elo + awards + Daily game (_profile), install + offline (_pwa); real-dice mode for a real table; online rooms built on _online but OFF (guard: docs/online.md).
- **Also:** Hub card (Hub `8f98da5`), link from the AI trainer (`7af2661`), PORTFOLIO row.
- **Verified:** `npm test` (engine, 13 tests; the rule tests fail on the old rule), `node tools/pwa-check.mjs` 18/18 WebKit, WebKit shots at 320 / 393 / landscape 659x393 / 1280 / 1440 with no overflow or console errors, live check of `7284b58`.
- **Open:** Tim's calls (progress.md); online design.
- **Piece 2 (same day):** levels re-tuned after measuring that Hard was no harder than Medium with 3+ players and two Hards tied 71% (docs/levels.md, 400 games per cell); real-dice picker; guided game fixed (computers had banked the 176 before the 7); reviewer fixes (320px seats, stepper, Start above the tab bar, game-over "won"). `npm test` 15/15, pwa-check 18/18.

## 2026-10-28: wave 3 "just make the games better" (builder)
- **Asked:** Tim: "Just make the games better" (videos, house rules, practical settings, iPhone layout).
- **Built:** Rules sheet Videos tab (GroupGrape + Misclick, both oembed 200 + description checked as the Bank dice game); 5-round quick game (the only real extra variant found, docs/rules-check.md) with a short-game Hard mix (docs/levels.md); Undo in real-dice mode; "Keep screen on" switch (Wake Lock); landscape setup in two halves; 320x568 setup fits; first-visit offer lifted above the tab bar; rules-sheet links dark blue.
- **Verified:** `npm test` 16/16 (the 2 new 5-round tests failed first); `node tools/pwa-check.mjs` 18/18 WebKit; measure-levels 1500 games at 5 rounds; headless WebKit click-through at 393, 320, 659x393, 1280, 1440 (5-round button, real-dice roll, Undo, reload keeps Undo, Videos links, Keep screen on), no overflow, no console errors.
- **Open:** Tim's calls in progress.md.
- **Kit sweep (same day, builder A1):** game-coach 1.2.0 + game-pwa 1.4.0 re-copied, first-visit offer `place:'auto'` avoiding Start (old tab-bar override removed); offer rects clear of tab bar + Start at 393×659 / 320×568 / 659×393, settings 320 px no sideways scroll, no selects, `npm test` green, pwa-check 18/18.

## 2026-11-27: fit pass (builder, portfolio "can I see everything" sweep)
- **Asked:** Tim: "make sure that they all are good in that aspect specifically" (spacing, sizing, fit; no restyle).
- **Found (8 people on one phone, 14-letter names, 4-digit scores):** the per-person BANK buttons ran off the right edge (393, 1280) or wrapped to 3 columns and pushed Roll under the tab bar (320); sideways the buttons sat 106 px under the tab bar; at 320 the "+412" gains overlapped the scores and names showed 4 letters; laptop score sheet hid the last 2 players (87 px sideways scroll); gains and "7 = +70" at 11 px; the "?" rules button a 22 px tap.
- **Built (css/style.css only, v6, build 11):** bank buttons share the row (minmax 0); the table shrinks first and the dice/pot scale with its real height (container queries); sideways Roll sits beside the bank buttons; narrow 4-a-row seats drop the redundant dot and tighten padding; gains/status and the phase line 12 px, bank-button names 12.5 px; 36 px+ invisible tap area on "?" and Undo; laptop score sheet widens with 6+ players.
- **Verified:** new `tests/fit-ui.mjs` (3 games x 5 sizes, 206 checks) fails 62 on the old code, all pass now; `npm test` 16/16; pwa-check 18/18 WebKit; screenshots looked at.

## 2027-01-01: shared kits e980ca45 / 2.5.2 / 1.0.4 (kit rollout builder, pwa 23)
- Kits copied; the lobby's Leave leaves the room, no message for a join that was left. Verified on the emulators in WebKit (join with the host away, reload without internet, host reload after a friend's move) + `npm test`.
