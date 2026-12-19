# 195: Checked-in wins gate merges; the full fun report runs every 3 hours

- Built: every museum's winning replays live in `src/sim/museums/wins.ts`, and `npm test` fails when a hand-made or saved museum has no checked-in win or a win stops winning. That test is now the merge gate for winnability, so rules PRs no longer wait on the fun search.
- Built: `.github/workflows/fun-report.yml` runs the full fun report every 3 hours on main, one job per museum. It also runs on a PR that adds or changes a museum file, on a PR labelled `fun-report`, and from Actions → Fun report → Run workflow with museum ids or `all`.
- Built: on the scheduled run, `node tools/qp.mjs fun-issues` files one unassigned `fun finding` issue per museum with out-of-range metrics. The issue carries a hidden key (museum and metric names), so repeat runs skip it, even after it is closed, and a new finding on the same museum updates the open issue. A run that fails or times out counts as a finding.
- Fixed: `fun` with no `--museums` plays the two hand-made museums again; `--museums all` adds the saved six (the default had grown to all eight since #192).
- Proved: tests, build and a 500-heist fuzz pass. Removing a museum's win, ignoring closed issues and loose key matching each fail a test. I ran the workflow's museum picker locally for each trigger: a PR that changes museum-2, adds a museum and edits tuning picks only the two museum files.
- Surprise: the slow part was never the winnable museums; one unwinnable trio costs six full searches through the #99 seating fallback, so a full report is 38 minutes on museum 2.
- Not finished: the bot still misses a known win on quick-easy-0; the checked-in replay covers it.
