# #132 Case-the-joint test no longer names an unbuilt thief

- `tests/case.spec.ts` clicked the Hacker as a locked, not-built thief. Once #98 built her, the click picked her and the test failed on main at 69061aa.
- The test now checks the locked-card behaviour on whichever card is locked, and skips it once every thief is built.
- Proof: the full Playwright suite passes on main at 69061aa (23 tests).
- Surprise: the second break of this kind in a day (after #119); CI not running Playwright (#124) is the real gap.
