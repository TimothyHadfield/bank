# Fair Expert: plan

## ROUND AGAINST THE COUNTER (started 2027-01-02 on branch `expert-beaters`; the lead's go; hard cap 20 job-hours, at most 6 jobs at once)
"Live" = network b, on main since build 26. "Counter" = a network trained from scratch only to beat a table full of one player (`train.py --beat`), 900 updates, what the old one got (`nets/counter-old.pt`, seed 201).

**Way:** `tools/fair/league.py` trains on from b with a learning rival (and his earlier selves) in one seat of half or more of the tables, the rest the crowd and itself. Three runs (`.github/fair-run.json`): a = the rival starts as the old counter; b = he starts from scratch three times; c = more of those tables, twice from scratch.

**Running:** 53316516977 (`league-a`, `-b`, `-c`, 150 min each; `live-counter-202`, `-203`), started 15:19 UTC, about 10 job-hours, done about 17:55 UTC. Then, about 8 more:
1. `gh run download 53316516977`; put the nets in `tools/fair/nets/` (`la.pt`, `lb.pt`, `lc.pt`, `counter-live-202.pt`, `-203.pt`), `export.py` each league net to a `.mjs`.
2. Choosing run, one job per net: `UPDATES=450 train.py out 60 211 --beat X.pt`, `versus.py X.pt 4 7 out/net.pt`, and the arena with the net as js/fair-net.mjs, `FAIR_LIVE` = a second checkout of main, `--against live --types hard,mix --games 3000 --seed 7`.
3. Freeze the chosen net in js/fair-net.mjs and tests/fair-net-cases.json (`npm test`), then the three fresh counters, `versus.py ... 5 401` for all six, and the arena cells of bars 2 and 3 (`--hero chaser --types exact` and `--types chaser`).

**Bars, committed before any of these runs:**
1. **Progress.** Three FRESH counters (seeds 201, 202, 203) of the new player and three of the live one, same 900 updates, measured with `versus.py` (average of 5/10/15/20 rounds, games not used in training). At 3 players the new player's BEST counter must get less than the live player's WORST one, and their averages must lie at least 1.0 point apart. At 5 players the average must be lower too.
2. **Nothing lost.** Against all Hard and against the mixed tables, 3-8 players, 5/10/15/20 rounds, 20,000 games a cell, seed 20270103, new and live in the same seat on the same dice: no cell where the whole 95% range of new minus live lies below -2 points, and for no table size an average of its 8 cells whose whole range lies below -1. Two players are untouched (solved table).
3. **Reported, no bar:** 3 players, 5 rounds, the chaser (banks to take the lead): his share among two Experts, and the Expert's among two chasers, new and live.
4. Same honesty tests (`npm test` with the new network): blind, sealed, no dice.
- **Choosing between a, b, c** (uncounted): a short counter (seed 211, 450 updates) and 3,000 games a cell against Hard and mix, seed 7. Lowest counter share at 3 players among those without a loss by bar 2; then the player is frozen and the bars are read once.
- If bar 1 or 2 is missed: stop and report, the live player stays.

## THE IDEA BEHIND IT: make it harder to beat at 3-8 players
A network trained only to beat a table of Experts gets 37.9% at 3 players (even 33.3), down to 14.4% at 8 (even 12.5). The auditor calls that acceptable.
- **How:** put such Expert-beaters in the training tables, train again from network b, pick one network, train a new searcher against it, then a new counted run. Keep it only if the searcher gets clearly less than now AND no bar in the counted table gets worse.
- **Cost, estimated from this job's measured times: about 17 job-hours** on GitHub: 4 training runs 11, choosing 0.7, a new searcher 1, the counted run 4. The first look (1 training run + a searcher) costs about 4 and can stop it there.
- **Risk:** the new network may give back points against the simple players, and a new searcher may find another way in.

## START HERE (2027-01-02): LIVE since build 26 (main 436b730), the auditor said GO without changes
**Counted result: all sizes 2-8 pass at all lengths** (run 53301843377, player frozen at 30225bf, 20,000 games a cell, 532 cells, seed 20270102, read once; raw cells in `docs/counted/`, read with `node tools/fair/read-count.mjs docs/counted/*.jsonl`). One bar was missed only where the lead had allowed it beforehand: 2 players, 5 rounds, always-10,000: 79.0% against Hard's 96.9%. Share = wins plus split ties.

| Players (even) | Average over 18 rival types, 5/10/15/20 rounds | Hard, same seat and dice | Against Hard in all other seats, 20 rounds | Weakest cell |
|---|---|---|---|---|
| 2 (50.0) | 69.5 / 74.3 / 75.4 / 76.1 | 54.4 / 56.4 / 57.2 / 58.0 | 74.9 | follower 49.9, 5 rounds |
| 3 (33.3) | 66.4 / 69.7 / 71.2 / 72.5 | 52.0 / 55.5 / 57.1 / 58.6 | 46.0 | Hard 41.2, 10 rounds |
| 4 (25.0) | 63.8 / 68.5 / 70.5 / 72.4 | 49.4 / 56.3 / 57.2 / 58.5 | 37.1 | Hard 32.1, 10 rounds |
| 5 (20.0) | 63.2 / 68.6 / 71.1 / 72.7 | 45.9 / 52.3 / 53.5 / 54.9 | 38.5 | Hard 32.6, 5 rounds |
| 6 (16.7) | 61.7 / 67.5 / 70.1 / 72.1 | 45.1 / 51.0 / 51.2 / 52.0 | 33.7 | Hard 26.4, 5 rounds |
| 7 (14.3) | 61.8 / 67.1 / 70.1 / 71.9 | 44.5 / 50.2 / 51.1 / 51.6 | 32.8 | Hard 27.0, 5 rounds |
| 8 (12.5) | 61.5 / 67.0 / 70.0 / 71.6 | 43.7 / 49.5 / 50.4 / 51.1 | 31.8 | Hard 27.2, 5 rounds |

**It can be beaten (bar 4).** One network trained 60 minutes only to beat a table full of Experts gets about 37.9% at 3 players (even 33.3), 27.7 at 4 (25.0), 23.0 at 5 (20.0), 19.5 at 6 (16.7), 16.7 at 7 (14.3), 14.4 at 8 (12.5): the last training window, all lengths mixed, in the training tables and not the arena. At 2 players the perfect rival holds it to 44.3/44.1/45.0/45.8 at 5/10/15/20 rounds (calculated).
**Second opinion (bar 7), own dice and loop, `tools/check/outside-sim.mjs`, 20 rounds, 4,000 games:** against Hard 74.8%, always-200 73.6%, always-10,000 92.8% with 0.3% of games 0-0 (the old Expert: 88.5%).
**Checks on the finished page:** unit tests, brute force, Easy/Medium/Hard unchanged, expert-ui, fit-ui, endview-ui, pwa-check 18/18, online on the emulators. Not checked: a real room on live Firestore, a real phone, challenge-ui.
About 24 of 30 job-hours used. The rating in js/app.mjs is 1445. Everything below is how it got here; the numbered next steps are done.

**Where it stands:** merged to main. The seal is built (`js/engine.mjs`, `answerBank` is gone), the new player is `js/exact.mjs` + `js/fair-duel.mjs` (2 players, solved) + `js/fair-net.mjs` (3-8 players, network).
**How runs start:** `.github/workflows/fair-duel.yml` runs the job list in `.github/fair-run.json` whenever that file is pushed on this branch (a manual start needs the workflow on main). Results: `gh run download <id>`.

**Run so far (choosing runs, no counted game):** 53277728693 and 53279861833 (2-player lean, trainer trial), 53280746911 (opening rule per length = `open-*`; training = `train-a` to `train-d`, 165 min each, started 09:45 UTC), 53282113845 (2-player table), 53283435311 (lower floors). About 14 of 30 job-hours once training ends.

**2 players, done:** lean 0.35, riders 0.15, plus an opening at level that spots somebody who only waits. Share = wins plus half the ties; even = 50. The solver agrees with a plain recursion within 1e-15 (`tests/fair-brute.py`). Two ways were tried against waiters (`tools/waiter-sweep.py`, runs 53288124974 and 53292421997, job `read-table-*`):
- (a) A tie worth 0.3 of a win or less when solving: 100% against a never-banker, worst rival 40.5/44.4/45.2/45.7 at 5/10/15/20 rounds.
- (b) **Chosen for 10, 15 and 20 rounds:** it remembers the biggest pot he let a 7 take in EARLIER rounds (`peak` in `hist`, public). If that was 100 / 200 / 200 or more and nobody has banked all game, it banks first at the first chance. Runs in the first 8 rounds of 10, all game at 15 and 20. Exact: worst rival 44.1/45.0/45.8; never banks 99.5/99.4/99.9; always 200: 72/73/74; 500: 78/75/71; 1000: 84/80/77. Simulated, uncounted, 10,000 games a cell, seed 7, always 10,000, Expert / Hard: 94.9/93.4, 93.7/91.4, 92.8/88.6. All bars held there.
- **5 rounds: no play reaches bar 8 at a floor of 44. The lead's choice, 2027-01-02, before any counted game: ship the 0.21 version as a STATED EXCEPTION to bar 8 against always-10,000 at 2 players and 5 rounds only** (somebody who only waits still can't come out ahead, and the 41% version is beatable by the chaser). Every other miss there still counts. Until the Expert banks first, a perfect rival can copy a waiter move for move, so reading history can't tell them apart, and banking first costs at least 8.56 points a game there. So at most 85.0% against a never-banker at a floor of 44 (`waiter-sweep.py bound`); Hard gets 97.0 against always-10,000. Best found at 44 (bank first in round 1 with a chance of 0.21 a pot): exact worst 44.3, never banks 80.6; uncounted 79.5 against always-10,000 (Hard 97.0), the only miss. At a floor of 41 (chance 0.75): uncounted 95.1 against always-10,000, but 45.5 against the chaser (under even) and 59.9 against early (Hard 66.5), two other misses. In the table now: the 0.21 version.

**Checked on this branch (2027-01-02, with the trial network):** `npm test` 28 pass; `tests/same-as-ref.mjs origin/main 20` all the same; `tests/expert-ui.mjs` all pass at phone and laptop size; `tests/expert-online.mjs` all pass on the emulators.

**Rivals who wait for 10,000, 3-8 players:** runs `train-a` to `train-d` already meet fixed pots of 50 to 10,000. `train-e` (seed 105, 130 min, same workflow, started 10:45 UTC) meets far more of those who wait for 1,000 to 10,000. It joins the choice in step 1 as `e.pt`; a net that is clearly worse than Hard against a simple fixed player (bar 8) is passed over. Uncounted look with the trial network (500 games a cell, seed 7, against all-10,000 tables, Expert / Hard): 3 players 92.7/93.2 (5 rounds), 92.4/89.8 (20); 5 players 97.6/60.6, 90.4/88.0; 8 players 98.2/78.3, 88.2/87.8. So the weak spot is the 2-player game: there, 300 games over 5 rounds gave 61 against Hard's 97.
Runs to wait for: 53280746911 (a-d, about 12:40 UTC) and 53285840436 (e, about 13:00 UTC).

**Network chosen (run 53300404647, 1,500 games a cell, seed 7, uncounted): `b.pt`** (seed 102, self-play share 0.15). Average lead over Hard across the 12 size/length pairs: a 13.2, b 17.2, c 13.6, d 15.5, e 15.3 points; none had a cell below even or a miss of bar 8, and b led in all 12. Main (50b2dfe) is merged in. **The commit that starts the counted run is the frozen player:** js/exact.mjs, js/fair-duel.mjs, js/fair-net.mjs, js/bots.mjs don't change after it. Steps 1 and 2 below are done.

Next steps, in order:
1. When 53280746911 is done, put the four `net.pt` in `tools/fair/nets/a.pt` to `d.pt`, commit, and let one job each run `export.py` on its net and then `arena.mjs --n 3,4,5,6,7,8 --rounds 5,20 --games 1500 --seed 7`. Choose the net with the highest average of "over Hard", among those with the fewest cells below even. Note the minutes a cell takes: the counted run must fit in the 30 hours.
2. Export the chosen net into js/ and tests/, `npm test`, commit. That commit is the frozen player.
3. Counted run as fixed under "Bars" (split by `--n` and `--rounds` over at most 11 jobs) and the searcher `train.py out 60 201 --beat tools/fair/nets/X.pt`. Read once.
4. `EXPERT_SIZES` in js/app.mjs = the sizes that passed; the rating in js/app.mjs (still 1840) = 1255 + 400 log10(p / (1 - p)) with p = the counted share against Hard, 2 players, 20 rounds; rewrite the Expert lines of docs/levels.md and progress.md; `node tools/check/outside-sim.mjs . duel 4000` and `many`.
5. Report to the lead for the audit.

**Limits of the brief (from the lead):**
- Work only in this worktree and branch. Another session may bump js/online.js on main: fetch before pushing. Commit with explicit paths, never `git add -A`, messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- **Not to main: an auditor checks it first.**
- Don't touch kit copies: js/table.js, fx.js, online.js, profile.js, coach.js, pwa.js, sw.js. Easy/Medium/Hard play stays exactly the same. Stats and records saved on people's devices stay as they are.
- Training, solving and arenas run on **GitHub Actions** in the bank repo: **30 job-hours in all, up to 12 jobs at once**, short parallel jobs. All our runs together may have at most 38 unfinished jobs: count first. Laptop: one light process at most, none while `wt/_slots/quiet.lock` exists.
- One browser at a time: take `wt/_slots/slot1.lock` with your own name, delete only your own. No installs on the laptop. Never ask permission. Never write into a .claude folder. Create files with Write/Edit only.
- Texts that become untrue are corrected on the branch in the present style: the level help "perfect play for 2 players. It can bank right after you", the 1840 rating, docs/levels.md.
- Final report under 350 words: the table in short, fairness proof, weakest matchup, what the person sees differently, commit, doubts.

## Tim's words (2027-01-02)
> "has our bank expert tried playing against multiple players rather than just one on one, because that's a lot different than 1v1. It should be good at every combination of opponents though. Also, bank is a game where you need to make sure the AI aren't cheating at all by knowing if the opponent chose to bank or not, or anything like that. It's so depended on luck that certain strategies have minimum levels of success, such as only banking at 10,000 pts every round or something like that, will always have a win rate of say 5% or something like that, which is why I'm skeptical of this 97% win rate."

## What "fair" means
Every choice for a pot is made without knowing what anyone else chooses on that same pot. Allowed: scores, pot, roll number, round, who banked on EARLIER pots. It holds both ways: the person must not see a computer's choice before making their own.

## What was wrong (the lead's own simulator, tools/check/outside-sim.mjs, 4,000 games a line, 20 rounds)
- No peeking at dice or hidden data, but `answerBank` (js/engine.mjs) asks Expert again on the same pot after the person banks. Against Hard: 96.5% with it, 77.0% without. Against a person who copies banks while ahead: 83.1% with, 41.2% without.
- Against someone who only banks at 10,000, 88.5% of games end 0-0 (won 9.5%, lost 2.0%).
- With 3+ players Expert doesn't exist; the level is Hard, about average at 8 players (docs/levels.md).

## How others solved it
- No published solution for Bank found (two searches, 2027-01-02).
- Closest: "Optimal strategy of the simultaneous dice game Pig for multiplayers: when reinforcement learning meets game theory", Scientific Reports 2023, https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10199029/ . Per the search summary (paper not read in full): dynamic programming with a mixed equilibrium for 2 players, then an extension to more players.

## Measured so far (tools/duel-eval.py: exact win shares without dice noise, tie = half; margins to 1000, pots to 600)
Fair 2-player play from level, share at 5 / 10 rounds. "Lean" = how far the play assumes an ordinary rival; 0 = pure equilibrium.

| Rival | lean 0 | lean 0.2, riders 0.15 |
|---|---|---|
| the worst possible rival | 50.0 / 50.0 | 50.0 / 50.0 |
| always banks at 50 | 70.5 / 72.9 | 71.6 / 74.3 |
| always banks at 100 | 70.1 / 69.0 | 71.1 / 70.6 |
| always banks at 200 | 68.3 / 66.3 | 68.9 / 68.3 |
| always banks at 300 | 65.9 / 65.2 | 66.3 / 67.4 |
| always banks at 500 | 54.0 / 56.6 | 54.1 / 57.2 |
| never banks | 50.0 / 50.0 | 50.0 / 50.0 |
| banks at 200, or on the pot after you | 66.9 / 65.6 | 68.2 / 68.8 |

- Lean 0.1 (riders 0.15 or 0.4) is within 0.3 points of lean 0, apart from 73.4-73.5 against "always banks at 50". Lean 0.35 and above, and every 20-round figure: **not run** (stopped for the reset).
- At level the equilibrium never banks first: the rival left alone passes you 5 times in 6. So it still ties a never-banker 0-0, and a lean up to 0.2 does not cure that. **Open problem.**
- Ahead it banks first about 3-12% of the time, behind about 70-85%, once the pot is big enough to matter.
- Not measured: play against today's Hard, and how much the limits on margins and pots matter at 20 rounds (at 2 rounds, pots to 600 or 1500 agreed to 3 decimals for margins up to 100).

## Ways
| Way | For | Against |
|---|---|---|
| A. Pure equilibrium | proven floor of half at 2 players | ties never-bankers 0-0, wins less against ordinary play; 2 players only |
| B. Equilibrium leaning to an ordinary rival | same sweep, floor measured exactly | bigger lean gives up some floor |
| C. Net trained by self-play against a population | fits 3-8 players | no proof, only measurement |

## Chosen way
**2 players: B.** Take the biggest lean whose worst-rival share from level stays at 48% or more at every length (48% was a builder's reading of "about half"; 47% since the lead's choice, see bar 2). For the never-banker, try in this order: a bigger lean with more riders; then reading the rival from EARLIER pots only (a rival who has let several big pots ride gets a table with more riders), with the floor measured again. Ship bank chances on a coarse grid of margin, pot and rounds left; work out "alone in the round" live from the value table; check the shipped grid, not only the solver, against the worst rival.

**3-8 players: C.** One small net for bank/stay, softmax choice so copies of it don't move together. Inputs: pot, rounds left, my margins, rivals sorted by score within "still in" and "banked". Trained on win share against itself, older copies, Hard, Medium, Easy, fixed pots 100 to 10,000, copiers, early and late bankers, in mixed and uniform tables. torch is on the laptop but training goes to Actions.

**Sealing (engine, only tables with an Expert seat):**
- Right after the roll, all computers still in choose; the seats that bank are stored as a seal. Draws come from a per-game salt and never from the dice. The Daily game needs a salt everyone shares (look at how Daily picks its level first).
- The seal opens when the next roll happens or when no person is still in. On a roll: sealed banks are paid on the old pot first, then the next player still in rolls, in the same move, so nobody sees a computer's choice while that pot can still be banked. If everyone banked, the round ends without a roll.
- One person banks while another is still in: the seal stays shut.
- Online: `publicView` must strip the seal and the salt, which the host keeps; `bot` then always answers "roll" on these tables. To check: js/online.js sends only `publicView` to the room, and where the host's full state is kept.
- Screen: no new element; the computer's bank shows at your Bank or Roll tap, using the present bank message. `present` in js/app.mjs shows the roll before the banks, so these banks must come first.
- App: `expertFits` / `levelFor` then depend on which table sizes pass.

## Bars (set before any counted game)
1. Solver = brute force on a small game, within 1e-9.
2. 2 players: worst-rival share from level at least **44%** at 5, 10, 15 and 20 rounds, for the shipped grid. Share = wins plus half the ties. (Was 48%, then 47%; both lowered by the lead on 2027-01-02, before any counted game and after seeing exact figures, so that bar 8 can hold at 2 players too.)
3. Each table size 2-8 and length 5/10/15/20: better than Hard in the same seats overall, 95% range clear of zero; not worse than an even share against any opponent type tested (Easy, Medium, Hard, fixed pots 100 to 10,000, copiers, early and late bankers, itself, mixes). Start at 20,000 games a cell, seed 20270102, same dice for Expert and Hard; raise the count if the range is too wide.
4. A searcher that tries to beat it: report the worst type found per size.
5. Sizes that miss keep Hard and are reported.
6. Fairness: a computer's choice is identical whether or not the person banks on that pot; the seal never reaches the page or the room before it opens. Each new test is first seen failing on a planted fault.
7. Headline rechecked with tools/check/outside-sim.mjs.
8. (Asked for by the lead on 2027-01-02, before any counted game.) **Not clearly worse than Hard against any simple fixed player**: always banks at 50, 100, 150, 200, 300, 500, 1000 or 10,000, early, late. Clearly worse = the whole 95% range of the paired difference Expert minus Hard lies below -2 points. A miss counts like a miss of bar 3, **at 2 players too** (the lead, 2027-01-02, before any counted game).

### The counted run, fixed before it starts
- `node tools/fair/arena.mjs --games 20000 --seed 20270102`, all sizes 2-8, lengths 5/10/15/20, one cell per rival type. 19 types, every other seat the same type except `mix`: itself, mix (a new random draw of 13 types per seat and game), Easy, Medium, Hard, always banks at 50 / 100 / 150 / 200 / 300 / 500 / 1000 / 10,000, copier (200, or the pot after the first bank), follower (only after a bank), chaser (banks to take the lead, 120 when leading), early (roll 4), late (roll 9), person (a new target of 80-360 every round).
- Hard plays the same seat on the same dice, so "better than Hard" is a paired difference.
- **Bar 3, first half:** per size and length, the plain average over the 18 types other than itself of Expert minus Hard; the 95% range must be above zero.
- **Bar 3, second half:** a cell misses when its whole 95% range lies under an even share (1 / players). Any miss at any length = the size keeps Hard (bar 5).
- Bar 4 is a report, not a pass mark: a network trained 60 minutes against a frozen Expert in all other seats (3-8 players); at 2 players the exact worst rival.
- Choosing the network used other seeds (training seeds 101-104, choosing seed 7). The counted seed is played once and read once.

## Order of work
1. Finish the lean runs on Actions, choose, add brute-force and worst-rival checks. 2. Seal in the engine with tests. 3. Train and measure 3-8. 4. Wire the app, texts and rating. 5. Screens at 393 px and laptop width (phone-check and design-taste skills). 6. Final table, commit, push, report to the lead for the audit.

## How this could be wrong
- The model of an ordinary rival may not be how Tim plays: hence the floor and the many types.
- The grid may leak strength between its points: the worst-rival check runs on the shipped form.
- With 3+ players several rivals together can push anyone below an even share; only the types tested are covered.
- Lines in the same table share dice and types: judge each size on its own range.

## Files so far
`tools/solve-duel.py` (equilibrium), `tools/duel-eval.py` (exact share against a given or the worst rival), `tools/solve-lean.py` (lean), `tools/check/outside-sim.mjs` (the lead's simulator, committed unchanged).
