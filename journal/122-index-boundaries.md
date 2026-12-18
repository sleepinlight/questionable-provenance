# #122 Every folder with an index.ts is reached only through it

- Built: `tools/boundaries.test.ts` now applies the src/sim rule to src/art,
  src/crew, src/look, src/render2d, src/render3d, src/bots and src/gen. Code
  outside one of those folders imports only its `index.ts`. `specifiers()` now
  says whether an import is a dynamic `import()`.
- Exceptions, approved by the architecture thread: dynamic `import()` from
  src/main.ts (screens split into their own chunks with their CSS), and
  tools/coverage.test.ts reading three view files until #129 makes
  src/render3d/index.ts load without the DOM.
- Fixed: tools/main.ts reached into five bots files; src/bots/index.ts now also
  exports `funMetrics` and `measureMuseum`. src/ui/debrief.ts importing
  src/art/collection.ts is fixed by PR #121, merged into this branch from main.
- Proved: the rule listed all 11 crossings on main before the fixes. New cases in
  "catches each kind of crossing" cover each exception's edge. `npm test`,
  `npm run build` and a 500-heist fuzz pass.
- Surprised: src/render3d/index.ts calls `document.createElement` when it loads,
  so no Node test can import the 3D view's public entry.
- Not finished: removing the coverage exception is #129.
