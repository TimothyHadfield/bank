# Stronger computers: notes (wave 1, 2026-12-01, stopped by the session limit)

## 1. What "perfect" means here
Bank has no hidden information. Each decision is "bank now or stay in", and the dice are the only chance. Perfect play means maximizing the chance of winning the whole game, given all scores, the round, the roll number, the pot and who is still in. Two facts measured or derived:
- Risk-neutral expected points never say "bank": from roll 4, E[next pot] = pot x (24/36 + 2 x 6/36) + 24/36 x 7 = pot + 4.67. So a points-maximizer rolls forever. Only win probability gives a sensible answer, and it depends on the scores.
- 2 players: the state is (round, roll, pot, my score - your score, who is in), which fits a dynamic-programming table (score difference bucketed, pot capped). That is exactly computable offline and small enough to ship lazily (well under 1 MB). With 3-8 players the state is too big to solve exactly; the near-exact route is the 2-player table per rival, or a short expectimax over the next rolls with a win-probability estimate at the leaves.

## 2. Method chosen
Nothing new shipped this wave: the time ran out after the arena was built. Next builder: build the 2-player DP (value iteration over rounds from the last round backwards; within a round, both players' bank/stay choices after each roll), compare it with the current Hard in the arena, then extend to 3-8 players.

## 3. Sources
Not researched this wave (time limit). To do: published optimal-strategy work on "Bank" and the closely related "Pig" (Neller and Presser, "Optimal Play of the Dice Game Pig", The UMAP Journal 2004), which solved 2-player Pig by value iteration on win probability: the same method fits Bank.

## 4. Measured
Arena: `node tests/arena.mjs <new> <old> [games] [rounds] [sizes]` (real engine, seeded, seats rotated, 95% interval). Frozen baseline: `tests/baseline-ai.mjs` (= js/bots.mjs at 1cc560d), named `base`.
Old vs old (base2 among base, 600 games, 20 rounds): 2p 51.5% [47.5, 55.5] (fair 50), 4p 21.4% [18.1, 24.6] (fair 25), 8p 10.8% [8.3, 13.3] (fair 12.5). 2p and 8p are even; 4p sits just under fair, so re-check 4p with more games before trusting small gains there.

## 5. Next step toward perfect
2-player exact DP table for "bank any time" (and the "no banking before roll 3" option), then a 3-8 player extension, each measured against `base`.
