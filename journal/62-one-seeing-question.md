# 62: One seeing question, sighting outcomes in a mechanic

- Built: one line-of-sight rule, `sightLine` in `world.ts`, that guard and camera cones and the crew's sight all use (the crew checks it both ways, so it stays symmetric). It has a place for cover: a fixture's new `covers` hook hides whoever stands on it from every viewer. Glimpse, close look, second sighting and camera outcomes moved from `step.ts` into `mechanics/sightings.ts` behind a new `onSighting` hook, so a new kind of watcher needs no core edit.
- Proved: all 108 existing tests pass unchanged, and the final states and player views of 400 random heists hash the same before and after (`6295c93b`). One new test shows a cover fixture hides a thief from a guard and a guard from the crew. 2,000-heist fuzz clean, build and 16 browser tests pass.
- Surprised: the crew's sight and the guards' cones already used the same Bresenham line; only the code was copied.
- Not finished: cover itself (room features) is not built; shared base rules are the architecture thread's issue after #48.
