# 210: the arrest browser test waits for the zoom

Built: the arrest test in `tests/board3d.spec.ts` now polls the tile spacing until the arrest zoom has passed 1.2 times its starting value, instead of sleeping 600 ms and checking once. It then checks the card is still up before taking the screenshot and pressing Space.

Proved: with Chrome's CPU throttled 12 times, the old test failed 1 run in 3 with the same signature as CI (235 px against a 275 px threshold), and the new one passed 3 of 3. At 25 times it passed 4 of 4. The full 3D spec, unit tests, build and a 500-heist fuzz pass.

Surprised by: the failing value in CI was exactly the starting spacing, so the zoom had not begun at all. WebGL renders slowly in CI and GSAP's lag smoothing caps how far its clock moves on a slow frame, so animation time falls well behind wall time. The game is fine; only the test assumed the two clocks match.

Not done: nothing. The fix changes no game code.
