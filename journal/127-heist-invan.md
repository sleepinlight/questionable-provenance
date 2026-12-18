# 127: heist screen reads inVan

- Built: `inVan` in `src/sim/world.ts` now takes `Pick<State, 'map'>`, so the heist
  screen's win text passes its `PlayerView` to `inVan` (through `src/sim/index.ts`)
  instead of indexing `map.terrain` for `'van'` itself.
- Searched `src/ui/` for other hand-written van checks: this was the only one. The
  van comments and copy in `heist.ts` and `case.ts` decide nothing.
- Proof: `terrainAt` returns the same terrain as the old index for every in-bounds
  tile and `'wall'` outside, which was already "not in the van", so the list of
  arrested thieves is the same. `npm run build`, `npm test` and the fuzz pass.
- Surprise: none. The renderers still compare terrain to `'van'` to draw van tiles;
  that is drawing, not the arrest rule, and outside this issue.
- Not finished: nothing.
