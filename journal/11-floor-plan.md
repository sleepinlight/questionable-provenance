# #11 Title, case the joint, debrief

- Built the title (daily heist, random museum with size and difficulty, tutorials, the wall), case the joint and the debrief. The router in `main.ts` now swaps screens in the page; the heist screen tears down its view, key listener and test hook.
- Case the joint draws the plan from `playerView(newState(...))` in the chosen board view and marks each known obstacle with the thieves who have a clean answer (`planAnswers` in `src/sim/crews.ts`). Pointing at a thief dims what they cannot answer.
- A crew that cannot win at all cannot start: `canWin` runs the real actions on the full truth with guards, staff and time set aside, and judges a crew as a set, not a seating. The screen suggests the nearest crew that can win.
- Both come from the registry: a thief's own quiet action that changes a fixture without evidence, a fixture that lets them through, or a watcher that ignores them. #7 to #9 need no edit here.
- Proof: `src/sim/crews.test.ts` (Forger alone fails behind a locked door, picking and forcing both count, every seating on museum 1 agrees, offplan fixtures stay hidden), score tests in `heist.test.ts`, `tests/case.spec.ts` (screens, a 3D view built, destroyed and rebuilt in one page, the debrief adding to the collection). Fuzz 500 clean.
- Surprise: with only three thieves built there is one trio, so the blocked state cannot show on museum 1 until #7 to #9 land; it is covered by unit tests only.
- Not done: the van choice (waits for #10's multi-van format); the random museum and daily seed play a hand-made museum chosen from the seed until #10's generator replaces `museumFor`. Score constants are chosen and need Chaya's sign-off.
