# 47: Architecture phase 1: import boundaries, crew through the sim API, one look module

- Built: `tools/boundaries.test.ts`, run by `npm test`, fails when code outside `src/sim/` reaches past `src/sim/index.ts`, when `src/sim/` imports from outside itself, or when a board view imports `src/ui/` or `src/crew/`. On main it found 8 crossings: `src/crew` importing `tuning.ts` three times, and the views importing `src/ui/palette.ts` five times.
- Built: `src/look/` holds what the interface, the crew card and both views share: colours (`palette.ts`), walking motion and crowd placement (`motion.ts`) and panel sizes. `src/render3d/theme.ts` no longer re-exports shared values. The CSS `:root` colour variables are written into `index.html` from `palette.ts` by a small Vite plugin, so each colour is written once.
- `src/crew` reads rule numbers through the `tuning` namespace #6 added to `src/sim/index.ts`; no `src/sim/` change in this issue.
- Proved: screenshots of the title, both heist views, the won flat view, the crew sheet and the collection match main after #55 (0 pixels apart, 5 in the 3D view, the same as two runs of unchanged main). 106 unit tests, the build, a clean 5,000-heist fuzz, the fun report and the Playwright tests pass.
- Surprised: #6 merged mid-way and exported `tuning` as a namespace, which replaced the named exports this branch had added.
- Not finished: action labels, loudness and reasons still live in `src/crew/roster.ts` as well as the sim; that is #48.
