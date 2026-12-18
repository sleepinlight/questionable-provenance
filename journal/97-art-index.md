# #97 Export the collection store from the art index

- Built: `src/art/index.ts` now re-exports `addToCollection`, `loadCollection`,
  `provenance` and the `Acquisition` type from `collection.ts`. The debrief
  (`src/ui/debrief.ts`) and the collection wall (`src/art/wall.ts`) import them
  from the index, so `src/art` has one way in.
- Proved: `npm test` (173 passed), `npm run build`, a 500-heist fuzz with no
  invariant broken, and the two collection wall Playwright checks pass.
- Behaviour: `collection.ts` has no top-level side effects, so loading it
  through the index changes nothing at runtime.
- Left alone: `src/art/art.test.ts` still imports `collection.ts` directly,
  since it unit-tests that file from inside the folder.
- Not finished: nothing. The boundary test does not yet forbid deep imports
  into `src/art`; that would be a separate issue if wanted.
