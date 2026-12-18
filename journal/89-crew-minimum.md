# 89: the rules refuse crews smaller than three

- `newState` now throws "the crew needs N, the crew is M" when the crew is smaller than `crewSize(museum)`, which is three, or fewer if the van has fewer tiles. A unit test checks a crew of two is refused and a two-tile van still takes two.
- Every test, replay and default crew moved to three thieves. The unit-test helper's default crew is Muscle, Safecracker and Forger. Museum 1's van seats three in crew order, so the old `MS` and `FS` replays became `MSF` and `FSM` with the same moves. The checked-in win, the Forger ghost, the alarm escape and the Playwright win all still play to the same result.
- The heist screen's default crew (no `?crew`) is now `MSF`. A link it cannot start (old two-thief replays) shows the reason and a button back to that museum's crew picker, after a playtest found a blank page.
- `allCrews` in `tools/main.ts` lists only full crews of `crewSize(museum)`. With three thieves built that is one trio, so the fun report and tournament cover one crew until #7 to #9 land.
- Surprise: crew order decides who starts on which van tile, and the search bot at its default beam of 16 finds no win for the seating F M S, the one `allCrews` lists. The other five seatings win in 8 to 13 turns, and F M S wins at beam 32. So the fun check reports museum 1 unwinnable. This is a gap in the bot's search, not in the rules, and how to close it is Chaya's call.
- Proof: `npm test` (154 after merging main), build, Playwright (18) and a clean 500-heist fuzz pass. The fun check fails as described above.
