# 228 Ways in: windows and the Acrobat's unbolt

- Built `window.ts`: a `W` fixture in the outside wall line. Shut, it blocks movement and sight. Anyone next to it breaks it (1 AP, noise 6), guards in earshot investigate, and it is not evidence.
- The Acrobat's `unbolt`: a locked door to the outside, from the inside, 1 AP and silent. `opensOutside` in `alarm.ts` is the one test for a way in, and `exits` now uses it.
- Three windows in each saved museum, stacked on #226 so every one passes its guard fairness test. The test now counts a window as broken where it counts a door as open.
- Drawn in 3D as a sill, a glazed pane with a cross bar and a lintel, with shards once broken. The flat view draws the plan symbol.
- Proof: rules tests for both actions, the fairness and cutaway tests on all museums, and 5,000-heist fuzz runs on the two demo museums, museum 1 and quick-hard-0.
- Surprise: `alarm.test.ts` already used `W` for a test tripwire, so the registry refused the second claim. The test now uses `Z`.
- Not done: no checked-in win goes through a window yet, and the generator (#10, paused) doesn't place windows.
