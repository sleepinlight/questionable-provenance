# #151 The one-move hint reads its AP from the sim

- The heist screen's one-move click note ("move N, 1 AP") now takes the move's cost from `actionChoices`, the same lookup #139's two-move hint uses. Both lookups run only when their hint is shown, so hovering other tiles does no extra work.
- Checked `src/ui/` and `src/crew/` for other costs written as literals. None: the card renders `ActionChoice.cost`, the planned Chat reads `tuning.ACTION_AP` through `src/sim/index.ts`, and the always-on abilities' `cost: 0` is not an action cost.
- Proof: `npm test` (209 passed), `npm run build`, a clean 500-heist fuzz, and the full Playwright suite. A scratch Playwright run on museum 1 read the click note on one-move and two-move tiles on main and on this branch; the text is identical ("Click: move 2, 1 AP.").
- Surprise: the flat view draws its own `MOVE N · 1 AP` note in `src/render2d/index.ts` with a literal 1. The board-view contract carries no cost, so fixing it is a shared type change; filed as #155.
- Left as is: `choices()` hides a cost of 1 in action labels (`cost !== 1`), and the screen gates moves on `ap >= 1`. Neither writes a cost, but both assume the usual cost is 1.
