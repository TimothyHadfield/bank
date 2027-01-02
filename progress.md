# Bank: progress

## START HERE
2027-01-02, **branch `online-standin`, for the lead to merge** (pwa 27, app v26): **an online room no longer freezes when somebody leaves.** The kit asks a stand-in for its move even when it doesn't hold the dice (the engine still has that seat as a person); it answered "roll", which threw "It's not your roll." every 1.5 s, and the room stood still once the stand-ins' turn came. Now it answers `stay` (nothing happens), and `skipBot` in js/engine.mjs keeps it quiet while a person can act, so there are no extra writes. Tests: `tests/standin.test.mjs` (in `npm test`), `tests/standin-online.mjs` (emulator: one and two people leaving, every level; the second argument runs it on another build). Known, not changed: a stand-in acts once per 1.5 s step, so when the dice move faster it lets some pots go by without choosing.
2027-01-02, **LIVE since build 26** (pwa 26, app v25; audited): **Expert is blind and plays at every table, 2 to 8 players** (id `exact`: `js/exact.mjs`, `js/fair-duel.mjs`, `js/fair-net.mjs`). It replaces the Expert that could bank a pot after seeing the person bank it (`answerBank`, gone). On tables with an Expert computer the computers choose at the roll, the choice stays in `s.seal` and comes out once no person can bank that pot (`openSeal` in js/engine.mjs); `publicView` keeps `seal` and `salt` out of online rooms. Everything, with the counted results: docs/fair-expert-plan.md. Tests: `npm test`, `python tests/fair-brute.py`, `node tests/expert-ui.mjs`, `tests/expert-online.mjs` (emulator), `node tests/same-as-ref.mjs origin/main` (Easy, Medium, Hard unchanged).
2027-01-01 (pwa 23): **shared kits swapped: `online.js` e980ca45, profile 2.5.2, fx 1.0.4** (nobody waits after the host's page reloads right after a friend's move; leaving takes at most about 3 s). `js/app.mjs`: Leave in the lobby really leaves the room, a room already left can't say "closed" over the next game, a join that was left says nothing (`r.left`). "Joining…" has no Cancel button (Tim's call if it should).
2026-12-14 (pwa 13): **game log + challenge games** (profile kit 2.0, copied unchanged). `logSync()` in `js/app.mjs` runs on every `renderTable()` and on the setup screen; names and per-game numbers are `LOG`/`details`. A challenge game has no real-dice Undo. Pass-and-play is logged but never a challenge. Online records open when the game starts; not checked on live Firebase. Test: `node tests/challenge-ui.mjs <url> <outDir>`.

Last updated 2026-11-27 (fit pass). Read this file, then CLAUDE.md, then docs/levels.md, docs/online.md and docs/rules-check.md. chat.md has the session log.
Live: https://timothyhadfield.github.io/bank/ · repo TimothyHadfield/bank (Pages, main / root).

## Goal right now
A real Bank dice game that beats the paid iOS app ("Bank – A Dice Game", Micah Wilson, $1.99): 2-8 players, good computers, pass-and-play, real-dice mode, rules + guided game, stats, install. Online rooms ON since 2026-10-27 (Tim: "enable it to all games for now and we can disable it later if it becomes too much").

## Status
| Part | State |
|---|---|
| End view 2026-12-09 (app v9, style v7, pwa data-version 12) | Tim: "Once a game finishes, the user wants to be able to see how everything went ... or just have a picture of the board". The results sheet could only be closed by tapping its dark edge. Now it has "See the board": the sheet goes, the table stays (seats, last dice, pot, Scores tab/side table) and the action row reads "Game over · <result> · Show result" (once the results were seen; before that the big "See results" button is unchanged). `node tests/endview-ui.mjs [url] [--shots dir]` (a real 4-player 5-round game finished by the real computers in the page; WebKit 393x659 + Chromium 1280x800): failed on the old build, passes now. `tests/fit-ui.mjs` not rerun; online not tested with two phones |
| Rules engine + bots tests | Done, 15 tests (`npm test`) |
| Computers Easy / Medium / Hard | Done, measured: docs/levels.md |
| Table look, sounds, animations | Done (_table 1.0.2, _fx) |
| Rules sheet + guided game | Done (_coach, 10 steps, stacked dice) |
| My stats, Elo, awards, Daily game | Done (_profile) |
| Install + offline | Done, pwa-check 18/18 |
| Real dice (pass-and-play) | Done: Roll opens a picker, tap the two faces |
| Online rooms | ON (kit v2), ~440 writes / ~1,007 reads per game; two-phone real-Firestore test passed (docs/online.md) |
| Hub card, trainer link, PORTFOLIO row | Done |
| Fit pass 2026-11-27 | Done: 8 people on one phone fit at 320/393/sideways/laptop, all numbers >= 12 px, `node tests/fit-ui.mjs <url>` (206 checks, needs a local server) |
| Wave 3 (2026-10-28) | Done: Videos tab in Rules (2 checked videos), 5-round quick game (+ short-game Hard), Undo in real-dice mode, "Keep screen on" switch, landscape setup in two halves, iPhone SE setup fits, first-visit offer above the tab bar |

## Authorized next steps
- (2026-10-27) Online switched on (Tim's go). Nothing else beyond upkeep.

## Standing instructions (Tim's words)
- "start building every single improvement you can think of after your competitor analysis."
- "For Online play, talk to me before you're going to set something up that requires anything more than the firebase system we already have set up or takes up a large portion of our free plan that we have."
- "I want to make our boardgames the best in every single metric we can."

## Traps
- **2026-12-30: profile kit 2.4.2 + shared `online.js` a77165e1** (build 18; a winner who leaves a finished online game keeps their name): the phone's Back closes My stats and Rules instead of leaving the site (`Profile.backStep` in `openRules`). Games between friends aren't wired here, so that part of the kit stays off.
- **2026-12-30: game-pwa kit 1.5.0** (build 15): the "New version" check no longer fires on a deploy that didn't happen. A newer server date is only a hint now; the live files must really differ (`js/pwa.js`, `sw.js`, `tools/pwa-check.mjs` copied unchanged).
- **Kits re-copied 2026-10-28 (w3-sweep): game-coach 1.2.0 + game-pwa 1.4.0.** The first-visit offer uses `place:'auto', avoid:['[data-act="start"]']`; the old `--coach-offer-bottom` override is gone (measured: covers neither tab bar nor Start at 393×659, 320×568, 659×393; pwa-check 18/18).
- **Kits re-copied 2026-10-27 (kitfix):** game-coach 1.1.0 (rules tabs wrap instead of scrolling sideways; a note beside a tall target keeps title + 2 lines + buttons) and game-pwa 1.3.0 (`data-extra` on the pwa.js tag caches files loaded later by script). Copies stay byte-identical to `../_coach` / `../_pwa`.
- **`online` in js/app.mjs is the room controller, made on every load** (to resume a room), so it is never a sign of "in a room". `PWA.safeToReload` tests `snap` (the room snapshot) instead. The old `!online` test kept pwa-check at 16/18 (no auto-move to a new build ever); fixed 2026-10-27 kitsweep, 18/18 WebKit.
- **online.js cache stamp (2026-10-27):** every import of `js/online.js` uses `?v=9e5f984d`, the `_online` content stamp. After a re-copy: put the new stamp from `node ../_online/tools/stamp.mjs` there, bump the importing file's `?v=` (and pwa.js `data-version`), then `node ../_online/tools/stamp.mjs --check .` must say OK.
- Shared kit files are unchanged copies (list in CLAUDE.md). Fix them in the kit, not here.
- Bots must never use the game's rng (the Daily game gives everyone the same dice). Personal habits come from `unit(name, ...)` in js/bots.mjs.
- The engine's `normOptions` reads `DEFAULT_OPTIONS`; change the default there only.
- `node --test tests/` (a folder) fails on Windows here; use `npm test`.
- Bump `data-version` on js/pwa.js and the `?v=` numbers in index.html on each deploy.
- **Hard has its own mix for 5-round games** (`hardShort` in js/bots.mjs, `rounds <= 5`). Any change to Hard: measure both `node tools/measure-levels.mjs 400 20` and `... 1500 5`.
- Real-dice Undo keeps up to 30 earlier states in `G.undo` (saved with the game). Only local real-dice games have it.
- Video links: only 2 real Bank-dice-game videos exist (searched 2026-10-28; "Bank or Bust", "BANX", "Bang!" are other games).

## Decisions
- Rulebook (RulesPal) rules by default: anyone still in may bank at any time. The old trainer rule is the Settings switch "No banking before roll 3".
- 20 rounds by default (rulebook: "most play 20"); ties share the win.
- Computers decide inside each roll (one state change per roll), so online needs no extra writes for them.
- Medium = the Bank_Pro_AI v1 PPO net (checkpoint 4900) with an Easy-style round half the time. Hard = tuned rules (2p, jittered so two Hards don't tie), net + exact last round (3p+), a loose round 35% of the time from 5p. Numbers: docs/levels.md.
- Guided game: computers are level "tutor" (never bank round 1, so the 7 lesson shows).
- "Wait for me" is the default pace: the computers' rolls wait for your Roll tap.
- Real-dice mode only in pass-and-play; computers' rolls are typed in too and Skip is hidden.
- 2026-11-25 (Catan-lessons pass, app v8 / css v5 / build 10): after the last round the table stays 5 s (2.5 s when computer speed or animation speed is Fast) with the winner's seat glowing gold (`.seat.won`), then the results sheet (was 0.35 s); "See results" opens it sooner. Already fine: random first roller, no page scroll at 393×659 / 1280×720, computer rolls 1.5 s apart when you're still in, no hidden info to reveal.

- 2026-11-27 fit pass (css v6 / build 11): the felt is a size container and its dice/pot shrink with its height (`@container` 215 / 175 px); felt min-height 150 on phones; per-person bank buttons use `minmax(0,1fr)` columns; sideways with several people here Roll sits beside the bank buttons; at <= 420 px with 4 seats a row the name dot hides (top border shows the colour), at <= 360 px the seat row runs 7 px wider; "?"/Undo get an invisible 36 px+ tap area; laptop side sheet widens (`:has(table.wide)`) so 8 columns show.

## NOT verified
- **Expert: every pre-merge check passed 2027-01-02** (expert-ui laptop, expert-online twice on the emulators, pwa-check 18/18, fit-ui, endview-ui, challenge-ui, `npm test`, exact.test). Not checked: a real iPhone, and an online room on the real servers. At Fast speed online, Bank is open only about 0.4 to 1.3 s before the computer's next roll in headless WebKit (measured; main with Hard does the same).
- Fit pass: container queries + `:has` need iOS 16+ (older iOS falls back to the fixed sizes); only headless WebKit/Chromium checked.
- A real iPhone (only WebKit at iPhone size), sound on a device, home-screen install on a device.
- Online rooms on two real iPhones (two headless WebKit phones on real Firestore only, 2026-10-27).
- "Keep screen on" on a real iPhone (WebKit headless grants the wake lock; iOS home-screen apps only support it from iOS 18.4).
- A 5-round online room (no online test run with rounds 5; the engine path is the same as local).

## Reviewer gaps left (Tim's calls or later)
- BANK is disabled during the ~1 s roll animation; no shared leaderboard; phase line during the bust animation. (Undo in real-dice mode, 5 rounds and the offer over the tab bar were done 2026-10-28.)
- Tim's calls from wave 3: "Keep screen on" off by default; Undo is a word button in the top bar (the phase text shifts left once when it first appears); video list wording; 5 rounds offered though the rulebook says 10/15/20.

## Rejected / parked
- ~~Rollout search for Hard~~: measured no better than the rule set (2p 47.3% vs 47.3%, 4p 52.0% vs 54.7%), and slow.
- ~~Sharpened net, pot nerve, rules-only Hard at 3p+~~: measured weaker or more exploitable (docs/levels.md).
- ~~Made-up variants (other bust numbers, more safe rolls)~~: not documented anywhere (docs/rules-check.md), so not added.
- ~~Porting the v2 MCTS net~~: needs search at play time; the v1 net plus tuned rules were enough.
