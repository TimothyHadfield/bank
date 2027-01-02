# Exact Bank computer — plan

> **Tim asked (2026-12-11):** "I'm really curious about AI skills in a online simple game and how they get so good. A while ago we worked on Bank AI and we made an evolution and whatnot that was alright but it seemed like it wasn't great and didn't get into the "perfect decision" range. Bank is a game that is maybe not amazing for a AI to be good at but maybe it is. We then went and tried to make a nural network I think and train it and I don't think I actually got thar far in making it good. I origonally reffered to the Dominion AI on the IOS app and whatnot becuase it seems actually perfect and is incredibly hard to beat in any way. We read the article written about how it was made and tried to recreate it but didn't get great results. I eventually kinda gave up. I then more recently just gave like a simple prompt that said improve the AI in all the games but don't really know what happened and don't think that was a great way to actually improve them. Now it's much later and we have a more talented Ai so I'm thinking that maybe we should relook at it again. what do you think about it?"
> **Instruction:** none given to build. Project rule: new formulas/models → plan first, tell Tim before building. So: planning only.

**Status:** phases 0 and 1 built on branch `exact-computer`, switched off, not live · Read first: Checked against the code.

## Checked against the code, 2027-01-01 (this section rules over the older text below)
Built on branch `exact-computer`; **off and not live**. What the December plan got wrong or left out:
- **Turn order.** After a roll the computer speaks first, then the person (the plan has this). What happens after the *person* banks depends on where you play, and the plan missed it: **offline** (`localAct` / `schedule` in js/app.mjs) the computer is not asked again and must roll at least once; **online** (js/online.js calls `game.bot`) it may bank the same pot.
- **So perfect play is not a big table of close races.** Whoever is ahead can wait and copy every bank; the lead then never shrinks. Proof, when the computer may answer a bank (D = its lead): the computer waits; if the rival banks, it banks the same pot (D unchanged); if the round busts, D is unchanged. So D > 0 is a certain win and D = 0 is at least a tie. A rival who waits and copies does the same, so against a perfect rival D < 0 is a certain loss and level is worth exactly one half. Also: at level, if the rival banks first, one more roll puts the computer ahead 5 times in 6, and then it has won.
- **"Luck caps the gain to a few points" is wrong** for the same reason: the edge comes from who has the last word, not from the dice.
- **Offline as it is today no computer can be made hard to beat**: a person who copies when ahead holds every lead, and each bank of theirs costs the computer a 1-in-6 bust. The level therefore needs to answer a bank; that is a small rule in js/engine.mjs for this level only (`answerBank`).
- **Behind, "exact" says nothing** (every move loses to a perfect rival), so catching up is solved against a fixed model of an ordinary rival instead (`MODEL` in tools/solve-exact.mjs). That part is optimal against the model, not proved against everyone.
- **Self-play can't check the table** (two exact seats tie every game). The checks are brute force over the real engine, and simulated games against the model and the perfect rival.
- bots.mjs, engine.mjs and net-weights.mjs had not changed since the frozen baseline (1cc560d), so `tests/baseline-ai.mjs` from `ai-strength` is still today's Hard. Its three files were copied here instead of merging the old branch.

### Bars, written before the first counted game
1. **Solver = brute force** on the small game: every value within 1e-9.
2. **Solver = simulation**: exact against `model`, 20 000 games each from level/20 rounds, 50 behind/10, 200 behind/10, 100 behind/2; each simulated share within 2.6 standard errors of the solved value.
3. **Never below half**: against `waiter`, `sharp`, `random`, easy and medium (5 000 games each, 20 rounds) the win share is never significantly below 50%, and no game is lost from a lead (every game checked).
4. **Against today's Hard** (`base` in a person's seat, one read, seed 11): 20 000 games at 20 rounds is the headline; 20 000 each at 5, 10 and 15 rounds too. Pass = interval clear of 50% at every length.
5. **Phone**: table at most 150 KB gzipped, a decision under 20 ms.
6. **Nothing hidden**: a decision reads only public fields and never touches the dice.

### Results, 2027-01-01 (measured: `node tests/exact-read.mjs`, run once, bars committed before it in 38dc431)
| Exact against | Win share (tie = half) | Won / tied / lost |
|---|---|---|
| today's Hard, 20 rounds | 96.65% [96.40, 96.90] | 19,329 / 2 / 669 |
| today's Hard, 15 rounds | 95.62% [95.33, 95.90] | 19,112 / 23 / 865 |
| today's Hard, 10 rounds | 93.09% [92.75, 93.44] | 18,518 / 202 / 1,280 |
| today's Hard, 5 rounds | 93.57% [93.23, 93.90] | 18,677 / 73 / 1,250 |
| `waiter` (perfect rival) | 50.00% | 0 / 5,000 / 0 |
| `sharp` (knows the copying trick) | 84.32% [83.31, 85.33] | 4,216 / 0 / 784 |
| random / easy / medium | 99.40% / 97.38% / 97.66% | 5,000 games each |

- All six bars passed. Solved against simulated (20 000 games each): 96.66 / 96.68, 84.50 / 84.27, 66.78 / 66.62, 33.06 / 33.14 (all within 1 standard error).
- For scale, not bars (5 000 games each, 20 rounds, turn order as offline today): Hard against Hard 49.94%; **today's Hard against `sharp` wins only 8.74%**; exact play that may *not* answer a bank gets 77.76% against Hard and 38.11% against `sharp`. So answering a bank is what makes the level hard to beat.
- Solved against a perfect rival from 0-0 (`node tools/solve-worst.mjs 400 800`, true value between the two numbers). Allowed to answer a bank: exactly 50% at every length, 100% from any lead, 0% from behind, as the proof says. Not allowed (offline today), the best any computer could guarantee: 5 rounds 45.7-46.2%, 10 rounds 28.7-30.1%, 15 rounds 20.2-22.6%, 20 rounds 15.4-18.4%. "No banking before roll 3" changes none of these.
- Table 7.7 KB gzipped. A decision takes under 1 ms in headless WebKit on the laptop (`node tests/exact-ui.mjs`); not timed on a real phone.

### What switching it on takes (not done, needs Tim)
1. His yes to how it feels: ahead, it never banks first and copies each bank on the same pot, so its lead never shrinks; level, it lets him bank first and then rolls once more. A game where he never banks first ends 0-0.
2. A name (proposal only: "Expert", like the other games), shown only with one person and one computer, since with more players it plays as Hard.
3. In js/app.mjs: load `js/exact.mjs` before such a game starts (also when a saved or online game with that level is opened), a button in the level row, a `LEVEL_NAMES` entry and a stats rating. Add both files to the offline cache and raise `data-version`.
4. A check in two-phone online play (not run).

## Decided by Tim
- (nothing yet)

## The answer (one sentence)
2-player Bank is small enough to **solve exactly** (backward induction on win probability, the method that solved Pig), so the top computer can play provably best moves at 2 players instead of guessing with a trained net; 3–8 players get a measured approximation built on that table, shipped only if the arena says it's stronger.

## Blockers / deciding constraint
- **Luck caps the visible gain.** Bank is mostly dice. Perfect play will beat today's Hard by a few points of win share, not crush it (*reasoned*; to be measured). Tim should hear this before we build, so "perfect" isn't read as "unbeatable".
- **Timing of decisions:** computers decide right after each roll, *before* a human can react (js/engine.mjs `computersDecide`). So against a human the computer is effectively the first mover; the solver must use maximin (my move first, then the worst reply), not a simultaneous-move equilibrium.

## What the evidence says
- Risk-neutral expected points never say "bank" (from roll 4 the next pot averages pot + 4.67), so a points maximiser rolls forever; only **win probability** gives sane play · *derived* · `origin/ai-strength:docs/ai-strength.md`.
- 2-player Pig was solved exactly by value iteration on win probability · *documented* · Neller & Presser, "Optimal Play of the Dice Game Pig", UMAP Journal 2004.
- Temple Gates' Dominion AI = neural net trained by self-play with TD learning, needed because Dominion has 500+ cards and a huge state · *documented* · templegatesgames.com/dominion-ai (notes in `AI & Machine Learning/Bank_Pro_AI/bank-ai-v2-mcts/NOTES.md`). Bank doesn't need that machinery: its state is a handful of numbers.
- No published Bank solver found (one web search, 2026-12-11) · *searched*.
- Today's strength · *measured 2026-10-27, docs/levels.md*: 1 Hard among Medium wins 55.0% at 2p, 33.5% at 4p, 11.3% at 8p (fair 50 / 25 / 12.5). Hard at 2p is a hand-tuned threshold rule (`HARD` in js/bots.mjs), at 3–8p the v1 PPO net + exact last round.
- Arena noise floor · *measured 2026-12-01, ai-strength branch*: old vs old 2p 51.5% [47.5, 55.5] over 600 games. So a few-point gain needs **≥ 20 000 games** per size to show (95% interval ≈ ±0.7 pt).

## What exists today
- Rules engine `js/engine.mjs` (pure). Rolls 1–3: 7 → +70, else +sum; from roll 4: 7 busts, doubles double the pot, else +sum. Bank any time after the first roll (option `early:false` = not before roll 3). Ties = shared win.
- Computers `js/bots.mjs`: one question after each roll, "bank now?" (`decide(s, me, rng)`). Levels easy / medium / hard / tutor; `finalRound()` is already exact for the last round.
- Branch `ai-strength` (7bed533, not merged): `tests/arena.mjs` (seeded, seats rotated, 95% interval) + frozen `tests/baseline-ai.mjs` (= bots.mjs at 1cc560d) + `docs/ai-strength.md`. Phase 0 merges these.
- Separate, older attempts (not touched by this plan): `bank_ai_project` (Q-learning trainer site), `AI & Machine Learning/Bank_Pro_AI` (PPO net = today's Medium; v2 MCTS plan).

## How the exact solver works (2 players)
- **State:** rounds left after this one, my score − rival's score (D), pot, roll number (1, 2, 3 or "4+"), who is still in (both / only me / only rival).
- **Between rounds:** V[left][D] = my chance to win the game from the start of a round. After the last round: 1 if D > 0, ½ if tie, 0 if behind.
- **Inside a round, at fixed D:** the pot only ever grows until a bust, so values are computed from the biggest pot downward with no iteration (pots above a cap, e.g. 4000, are treated as "bank").
  - Only me in: best of bank (V[next][D+pot]) and roll (1/6 bust → V[next][D], else the new pot).
  - Only rival in: rival picks whichever is worse for me.
  - Both in: I choose first, rival replies knowing my choice (maximin). Both banking gives D unchanged.
- **Shipping:** the only big table is V[left][D] for left 0–19 and D clamped to about ±4000 → ~20 × 8000 numbers; quantised and maybe stored at D step 2 with interpolation, budget **≤ 150 KB gzipped** (`js/exact-table.mjs`, lazy-loaded only when an Expert seat exists). At each decision the computer solves the current round live for its own D (≈ 100 k simple operations, instant on a phone).
- **Game length:** V depends on rounds left, not total, so one table serves 5/10/15/20-round games. `early:false` needs its own in-round rule (bank disallowed on rolls 1–2), not a second table.
- Offline builder `tools/solve-exact.mjs` (node) writes the table; deterministic, re-runnable.

## Options
| Option | What it is | Cost (effort, $, risk) | How it fails |
|---|---|---|---|
| A | Exact 2-player solver (above) | ~1 builder session, $0, low risk (new level, old ones untouched) | Gain too small to notice; table too big for phones (mitigated by D step / quantising) |
| B | 3–8 players: per-decision search using the exact table as the judge (e.g. "me vs the strongest rival still able to beat me"), plus short rollouts with others playing Hard | 1–2 sessions, $0, medium risk | It's an approximation; may measure no better than today's net (then not shipped) |
| C | Retrain a bigger neural net / AlphaZero-style self-play (the Dominion route) | Days, $0 but laptop-heavy, high risk | Same as before: noisy dice make it plateau below exact play; can't prove optimality |
| D | Keep tuning the threshold rule | Small | Already plateaued (one-step rollout measured no better, bots.mjs comment) |

## Recommendation (ranked)
1. If only one thing is built, build **A**: it is the only option that can honestly be called *perfect* (at 2 players), and it doubles as ground truth to grade every other computer.
2. Then **B**, shipped only if the arena shows a significant gain over today's Hard at that table size; otherwise those sizes keep today's Hard and the report says so.
3. Not **C**: Bank is the wrong shape for it (see evidence).

## Deliberately NOT planned
- ~~A "chance to win" meter or coach hints from the table~~ · would be a new feature on screen; Tim's call, not part of this ask. Easy to add later since the table gives it for free.
- ~~Changing Easy / Medium / Hard~~ · players are used to them; the solver adds a level instead (see question a).
- ~~Touching bank_ai_project or Bank_Pro_AI~~ · separate projects.
- ~~Other games~~ · this is the template; each game needs its own "solve vs search vs learn" choice later.

## How this could be wrong
- "Maximin is right vs humans" → check: exact vs Hard with the exact seat forced to decide first vs simultaneously; both must beat Hard.
- "The table is exact" → check: two exact seats self-play 20 000 games from chosen states; simulated win rate must match the table's predicted V within the 95% interval. Plus a brute-force check on a tiny game (1 round, small pot cap) by plain recursion.
- "Last-round logic agrees" → existing `finalRound()` decisions must never contradict the solver where finalRound decides.
- "Phones can carry it" → table size check + decision time measured in WebKit at 393 px (< 20 ms per decision).
- "It beats Hard" → arena, ≥ 20 000 games, 2p, 5/10/20 rounds; must be above 50% with the interval clear of 50.

## Phases (each ships on its own)
0. Merge `ai-strength` (arena + frozen baseline) into main: done when `node tests/arena.mjs base base 2000 20 2` runs on main.
1. Solver + table + "Expert" 2-player level: done when the brute-force tiny-game test, the self-play-matches-table test and the arena (≥ 20 000 games, interval above 50%) all pass; table ≤ 150 KB gz; 393 px + laptop screenshots of the level picker; docs/levels.md row added. Push + live.
2. 3–8 players (option B): done when the arena shows a significant gain at a size; ship per size that passes, keep Hard's play at sizes that don't. Report the numbers either way.

## Questions for Tim
a. Add the exact computer as a **new top level** (e.g. "Expert") and keep Easy/Medium/Hard as they are? · recommended: yes (nothing changes for anyone who doesn't pick it; the name is his).
b. OK to build Phase 0 + 1 now? · recommended: yes ($0, new level only, old computers untouched).
c. Afterwards, use the same "can it be solved exactly?" test on the other games whose computers didn't improve in the 12-01 wave (Cribbage, Dominion, Clue, Risk, …)? · recommended: yes, one game at a time, after Bank shows the method works.

## Sources
- Neller, T. & Presser, C., "Optimal Play of the Dice Game Pig", The UMAP Journal 25(1), 2004.
- https://www.templegatesgames.com/dominion-ai/ (summarised in Bank_Pro_AI NOTES.md)
- Bank `origin/ai-strength:docs/ai-strength.md` (12-01 wave notes, arena noise numbers)
