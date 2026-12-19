# #148 Museum 1's target note describes its picture

- Built: museum 1's target note now reads "Oil on board. A coral arch on a
  teal column, with an ochre corner keeping score.", which is what
  `makeArtwork('museum-1')` draws. Content only: the museum file format and
  the art generator are unchanged.
- Decided: Andy chose to rewrite the note now and have generated museums (#10)
  take the target's whole label from `makeArtwork`, so label and picture share
  one source. Andy OK'd editing Chaya's museum file in her absence.
- Proved: the #131 Playwright test reads the new note on the wall after a
  museum-1 win; `npm test`, `npm run build` and a 500-heist fuzz pass.
- Not finished: the #10 half, recorded on that issue.
