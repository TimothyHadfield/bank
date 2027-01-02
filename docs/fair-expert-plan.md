# Fair Expert: plan

## START HERE (2027-01-02, stopped for a chat reset)
**Where it stands:** branch `fair-expert` (from main f8c7b25), worktree `C:/Users/timha/AppData/Local/Temp/claude/wt/bank-fair`. Plan drafted, three probe tools written, **nothing built in the app**: js/, texts and tests are untouched, and the live Expert still answers banks. No Actions workflow exists yet, 0 of 30 job-hours used. No processes or locks left.

**Decided:** remove `answerBank`; seal the computers' choices at the roll; 2 players = solved simultaneous game with a lean towards ordinary rivals; 3-8 players = one small net trained by self-play against a mixed population. Reasons below.

**Next step:** write `.github/workflows/fair-duel.yml` (manual start, one short job per lean/riders pair) and run there what the laptop did not finish:
`python tools/solve-lean.py 20 0.15 0 0.2 0.35 0.5 1` and the same with riders `0.4`.
Then choose the lean by the rule under "Chosen way", and go on with the order of work.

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
**2 players: B.** Take the biggest lean whose worst-rival share from level stays at 48% or more at every length (48% is my reading of "about half"). For the never-banker, try in this order: a bigger lean with more riders; then reading the rival from EARLIER pots only (a rival who has let several big pots ride gets a table with more riders), with the floor measured again. Ship bank chances on a coarse grid of margin, pot and rounds left; work out "alone in the round" live from the value table; check the shipped grid, not only the solver, against the worst rival.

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
2. 2 players: worst-rival share from level at least 48% at 5, 10, 15 and 20 rounds, for the shipped grid.
3. Each table size 2-8 and length 5/10/15/20: better than Hard in the same seats overall, 95% range clear of zero; not worse than an even share against any opponent type tested (Easy, Medium, Hard, fixed pots 100 to 10,000, copiers, early and late bankers, itself, mixes). Start at 20,000 games a cell, seed 20270102, same dice for Expert and Hard; raise the count if the range is too wide.
4. A searcher that tries to beat it: report the worst type found per size.
5. Sizes that miss keep Hard and are reported.
6. Fairness: a computer's choice is identical whether or not the person banks on that pot; the seal never reaches the page or the room before it opens. Each new test is first seen failing on a planted fault.
7. Headline rechecked with tools/check/outside-sim.mjs.

## Order of work
1. Finish the lean runs on Actions, choose, add brute-force and worst-rival checks. 2. Seal in the engine with tests. 3. Train and measure 3-8. 4. Wire the app, texts and rating. 5. Screens at 393 px and laptop width (phone-check and design-taste skills). 6. Final table, commit, push, report to the lead for the audit.

## How this could be wrong
- The model of an ordinary rival may not be how Tim plays: hence the floor and the many types.
- The grid may leak strength between its points: the worst-rival check runs on the shipped form.
- With 3+ players several rivals together can push anyone below an even share; only the types tested are covered.
- Lines in the same table share dice and types: judge each size on its own range.

## Files so far
`tools/solve-duel.py` (equilibrium), `tools/duel-eval.py` (exact share against a given or the worst rival), `tools/solve-lean.py` (lean), `tools/check/outside-sim.mjs` (the lead's simulator, committed unchanged).
