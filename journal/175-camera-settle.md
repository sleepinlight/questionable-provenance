Built: the 3D browser tests now wait for the camera to hold still before clicking a tile. `clickTile` in
`tests/board3d.spec.ts` reads the tile's screen position only once it has stayed put for three frames.
Cause: clicking a crew card pans the camera to that thief. The test read the tile's position at once and
clicked a moment later. On a slow runner the pan moved on in between, and the click landed on the next
tile. That was out of reach, so the Safecracker's second move on turn 7 (to 7,6, exactly 4 tiles away)
never happened, and the heist ended on turn 8 still playing. All three CI failures stopped at that click.
Proved: under load on an orb (4 tests at once), the unchanged test misdirected a click in 2 of 24 runs:
once at turn 7 as on CI, once at turn 4, where the tile was read 23 px from where the camera stopped
("Out of Safecracker's reach"). Locally, the turn-7 tile moves 9 px in the 60 ms after the card click.
The fixed test: see the PR for its stress runs. No retries, and no longer limits.
Surprised: the camera pan, not slow WebGL, decides it. gsap slows tweens when frames lag, so under load a
pan can outlast the next step. Normally the camera is already on the thief and nothing moves at all.
