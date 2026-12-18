# #67 Shared base rules

- Built: two named rules in `src/sim/world.ts`. `tileTaken` ("another thief already ends a move here,
  outside the van") replaces four copies in move, drag, `moveOptions` and travel orders.
  `targetNextTo` ("next to the target and not sealed") replaces the copies in `take` and `swap`;
  the swap passes `'case'` as the fixture it opens itself.
- `doorOpen` and the text renderer use `thiefAt` and `guardAt` instead of writing them out inline.
- From #64's review: `actionChoices` builds its known sets once, card tiles are keyed by action kind
  (two fallback icons no longer collide), and the heist screen takes cost and skill from
  `ActionChoice`. `perTurn` waits for #7.
- Proof: 400 random heists hashed before and after (final state, every `actionChoices` and
  `moveOptions` result on the way, text rendering): identical. `npm test` 122 passed, build clean,
  5,000-heist fuzz clean, 16 Playwright tests pass.
- Surprise: the bots' invariants restate rules too, but on purpose, as an independent check; left alone.
- Not done: #82's local `occupied()` in `door.ts` swaps to `thiefAt`/`guardAt` when the second of the two merges.
