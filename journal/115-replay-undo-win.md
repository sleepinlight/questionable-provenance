# #115 Win after undoing into a loaded replay

- Built: undo on the heist screen now lowers `loaded` (how many history entries came
  from `?replay=`) to the history length, so any action played after undoing into
  the loaded actions counts as played here and a win from there is recorded.
- Proved: a Playwright case in `tests/case.spec.ts` loads museum 1's win minus its
  last move plus a step west, undoes the step, wins with the original last move and
  checks the debrief says "First win for this crew here." and the wall has the piece.
  On main the same case fails with "A replay: watched, not stolen."
- Surprised: nothing; the issue's diagnosis matched the code.
- Not done: nothing left in this issue.
