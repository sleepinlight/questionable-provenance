# 144: Fun report counts waiting for night staff

- Built: `measureMuseum` in `src/bots/fun.ts` now removes night staff (`npcs`) as well as guards for the run the Waiting metric compares against, so waiting for a cleaner to pass counts as waiting. The Waiting row and the crew table's column (`tools/main.ts`, added to the issue's scope by the Fun metrics thread) now say "with no guards or staff".
- Proved: a unit test plays a small guardless museum where a cleaner steps into the one-tile corridor; the fastest win is 6 turns and 5 with staff removed. Without the change both runs are the same board and it fails (6 is not less than 6). It runs 2 searches, about a second. `qp fun` on museum 1, which has no staff, reads the same as main apart from the wording (Waiting 1 turn, fastest 8, 7 with no guards or staff). Night-staff before and after numbers are in the pull request.
- Surprised: a cleaner that walks the whole corridor deadlocks the search bot (no win in 40 turns), so the test museum lets it step only one tile into the corridor. One full `qp fun` run on a single museum took about 15 minutes on a busy 4-core orb.
- Not finished: nothing in scope.
