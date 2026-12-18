# 34: Guard torches, doorways and 3D by default

- Built: doorways that read as doors. The back wall beside an opening keeps full height on its far half instead of dropping to a stub, and each door has wall-coloured jambs, a set-back brown leaf, a lintel and a brass handle. The leaf, lintel and handle hide while someone stands in the doorway.
- Built: each guard's torch is a soft-edged spotlight from the hand, plus a faint additive fan on the floor (one shared geometry and texture). Every number is in `LIGHT.torch` in `theme.ts`.
- Built: the heist opens in the three.js view, and `?view=2d` forces the flat one. The camera starts on the whole map, van included, and frames it in the area the top bar, side panel and dock leave uncovered (`CAMERA.panels`, the same edges the flat view uses).
- Proved: before and after captures of museum 1 at the doors and at guard g2. `layout.test.ts` fails if the cut wall stays as low as before. All tests, the build and the Playwright run pass, and 1,000 fuzz heists are clean.
- Surprised: the window look came from the neighbouring wall face, not the door. The cutaway lowered it to a sill because a walkable tile sat beside it.
- Not finished: the torch fan is a floor decal, so it can show faintly past a wall the guard faces. The panel sizes are copied from the flat view's constants; reading them from the CSS `--dock` would keep both views in step.
