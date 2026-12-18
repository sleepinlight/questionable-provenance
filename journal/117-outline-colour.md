# #117 The piece outline colour comes from src/look/palette.ts

- Built: `PALETTE.outline` (`#1a2238`) in `src/look/palette.ts`. The flat view's five
  literals (staff, guard and thief outlines, the guard's cap, the thief's letter) and
  the 3D theme's `COLOURS.dark` now read it, so the colour is written once.
- Proved: `npm test`, `npm run build` and the 500-heist fuzz pass. Ran the heist and
  board3d Playwright specs on origin/main and on the branch and compared every image
  with `magick compare -metric AE`. All 11 flat-view images are pixel-identical.
- Surprised: the 3D captures are not bit-stable. Two runs of the same code differ by
  0 to 26 pixels per image, and the 250 ms mid-move "rising" shot catches the side
  panel at different moments. Against that noise the branch shows no difference.
- Not done: no shipped museum has night staff, so the staff outline is covered by the
  shared constant only, not by a screenshot.
