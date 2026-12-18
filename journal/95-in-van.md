# #95 One named inVan rule

- Added `inVan(state, p)` in `src/sim/world.ts` and replaced `sharesTile`, which was the same check under a name that meant something narrower. `tileTaken`, `passable`, the police arrest and the win in `step.ts`, the hand-off win in `crew.ts`, subdued-guard evidence in `guard.ts`, `score.ts` and both van checks in `crews.ts` now call it. `index.ts` exports `inVan` in place of `sharesTile`; the fuzz invariants and the heist test use the new name.
- Left as written: the guard and staff waypoint parsers and the van start tiles in `museum.ts`, which read the raw draft map before any state exists (Chaya's comment allowed leaving them), and `alarm.ts`'s `OUTSIDE` set, which is "outside the building", a different rule. The bots' own van checks stay too: invariants restate rules on purpose.
- Proof: `npm test` (173 passed, determinism hash and replays unchanged), `npm run build`, and the 500-heist fuzz is clean and prints the same results on main and on this branch (33,827 steps, won 22, lost 478, identical action counts).
- Surprise: #94's `crews.ts` had two more copies the issue did not list, one checking a tile index against the raw terrain array.
- Not done: a map-level form for the parsers; it would change which error a malformed waypoint that wraps past the row end gets, so it is not a pure refactor.
