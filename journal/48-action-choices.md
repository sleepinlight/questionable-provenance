# #48 Actions described by the sim

- Built: `ActionDef` now carries `label`, `note`, `noise` and `needs`, and every mechanic fills them in.
  `actionChoices(state, thief)` in `src/sim/choices.ts` lists each action with its cost, loudness,
  targets and why it is blocked, read through `playerView` so a reason never reveals unseen things.
- The heist screen and the info card both read it; `src/crew/roster.ts` keeps only icons and the
  skills not built yet (Hacker, Acrobat, Grifter). The old card action list is gone.
- `tools/coverage.test.ts` fails when an action has no icon, an icon names no action, a planned
  skill is already registered, a fixture is not drawn in both views, or a thief lacks a look.
  Checked by removing an icon and a 2D door drawing: both failed.
- The boundary test now ignores comments, so a path in a comment no longer trips it.
- Proof: `npm test` 114 passed, build clean, 5,000-heist fuzz and fun report on the merged branch,
  Playwright, and before/after screenshots against main at fcadf3d.
- Surprise: the card gained Take and Hand off tiles, which the old hand-kept list had missed, and
  the Anyone row now follows registry order (move, knock, take, hand, smash, peek).
- Not done: shared base rules (cleanup 3) is its own issue next.
