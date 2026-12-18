# 2: Foundation simulation

- Built: `step(state, action)` in `src/sim/step.ts`, a mechanics registry (`registry.ts`) that loads every file in `src/sim/mechanics/` by glob, and one file each for the crew's shared actions, guard, mechanical door, display case, Muscle and Safecracker. Mechanics add fixture and event shapes by augmenting `FixtureKinds` and `EventKinds`, so no core file changes.
- Also: a plain text museum format with hand-made museum 1 (`src/sim/museums/museum-1.txt`), the text renderer, `qp1~seed~crew~actions` replays safe in a URL, `playerView`, `nextTurn` and `moveOptions` for the views, and `src/board-view.ts` as types only.
- Proved: 40 Vitest tests. They cover every rule in scope, a mechanic added from a test file with no core edit, replay round trips, the determinism hash over five random heists, 100 random heists with invariants checked every step, and the checked-in replay that wins museum 1 in 8 turns.
- Surprised: `structuredClone` and sight lines rescanning every fixture cost most of the time. Copying state by JSON and finding sight blockers once per cone brought it to about 0.16 ms per step.
- Not finished: the alarm is the stand-in "seen means lose". Fog of war, footsteps, peeking and the night clock are for #6, so `playerView` returns the whole truth in the final shape. The 5,000-heist fuzz command belongs to #4.
