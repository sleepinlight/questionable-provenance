# #183 Scoped-out rooms stay shown

- Built: one rule, `scoped(state, tile)` in `src/sim/sight.ts`: a tile in a room any thief has seen into, or a doorway beside one. `guardInView` now counts it, so guards and night staff in a scoped room stay in the player's view, live, with no thief left to see them. That fixes the guard vanishing with the thief it arrests. Evidence there shows too.
- Everything that reads the crew's knowledge follows from that one function: `knownState` (the move rule, outline, cones, next-turn paths), footstep ripples, last-seen markers and travel stops. A peek now scopes its room for good, guards included.
- Bots' `crewSight: false` now skips only the last-seen marks, because the move rule reads rooms seen through `knownState`. That costs the search bot about a third more CPU on museum 1 (it rarely scopes every room, so the old skip seldom applied); logged for Chaya.
- Proved by a unit test that failed on main (guard missing right after the arrest), the peek test and the #143 crew-sight test updated to the new rule, 3D screenshots of museum 1 before and after an arrest, the 5,000-heist fuzz, and the fun report.
- Surprise: the #141 determinism replay relied on a lobby column hiding the guard from a thief in the lobby. Under the new rule a scoped room hides nobody, so the test now uses an off-plan column instead.
- Not done: the arrested thief's own pop-up and animation belong to the "Arrest pop-up and animation" thread.
