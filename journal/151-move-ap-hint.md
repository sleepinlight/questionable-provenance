# #151 The one-move hint reads its AP from the sim

- The heist screen's one-move click note ("move N, 1 AP") now takes the move's cost from `actionChoices`, like #139's two-move hint. The lookup lives once, in `Heist.moveCost`, and both hints and the board overlay read it.
- The flat view's hover note (`MOVE N · 1 AP` in `src/render2d/index.ts`) wrote a literal 1 too. `BoardOverlay.path` now carries `cost`, which the heist screen fills and `drawNotes` draws; Chaya approved the shared-type change. The 3D view draws no cost, so it is unchanged.
- Checked `src/ui/` and `src/crew/` for other costs written as literals. None: the card renders `ActionChoice.cost`, the planned Chat reads `tuning.ACTION_AP` through `src/sim/index.ts`, and the always-on abilities' `cost: 0` is not an action cost.
- Proof: `npm test` (209 passed), `npm run build`, a clean 500-heist fuzz, and the full Playwright suite. A scratch Playwright run on museum 1 read the click note on one-move and two-move tiles on main and on this branch; the text is identical ("Click: move 2, 1 AP."), and the flat view's note still reads "MOVE 2 · 1 AP".
- Surprise: the sweep of `src/ui/` and `src/crew/` missed the flat view's own note in `src/render2d/`; it surfaced while grepping tests for "1 AP".
- Left as is: `choices()` hides a cost of 1 in action labels (`cost !== 1`), and the screen gates moves on `ap >= 1`. Neither writes a cost, but both assume the usual cost is 1.
