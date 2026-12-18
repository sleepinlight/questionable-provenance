# #119 Debrief test independent of the thief count

- `tests/case.spec.ts` expected the debrief's other-crews line for exactly three built thieves. Once #93 added the Acrobat it read "3 other crews can pull this off." and the test failed on main.
- The test now checks the line's form (one of the debrief's three wordings) instead of a count that changes with every new thief.
- Proof: the full Playwright suite passes on main at 9e4472a (23 tests). CI does not run Playwright, which is why main went red without a failed check.
- Not done: the crew count itself still lives in the debrief; #112 moves it into the sim.
