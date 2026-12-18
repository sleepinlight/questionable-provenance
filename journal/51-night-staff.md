# 51 Night staff who block paths

- Built night staff (cleaner, maintenance) as a third kind of mover, `{ type: 'npc', id }`, in `state.npcs`. They walk a loop of waypoints one tile a phase through `ctx.walk`, block their tile through `canEnter`, stop rather than walk into anyone, and guards path round them. They see, hear and start nothing. The mechanic is `src/sim/mechanics/staff.ts`; the patrol planner moved to `routeSteps` in `world.ts` so guards and staff share it.
- The crew sees staff like guards: only while a thief sees them, with footsteps when heard and their next walk on the next-turn toggle (`PlayerView.npcs`, `NextTurn.npcPaths`).
- `sightings.ts` now ignores any watcher that is not a guard or a fixture, so a staff `watches` hook in #52 cannot fall into camera handling.
- 3D: cleaner in grey-green with a mop, maintenance in khaki with a toolbox and belt; no cap, torch or mask. Their next steps are ink chevrons, not amber, because they watch nothing. The flat view draws a plain grey disc.
- Proved by 14 unit tests in `src/sim/staff.test.ts`, the `night-staff` test museum (in `src/sim/test-museums/`, not shipped) with a replay where waiting for the cleaner is the clean route (one turn sooner runs into her), and a clean 5,000-heist fuzz with `terrain`, `overlap` and `paths` covering staff. Breaking the staff blocking rule on purpose made `overlap` fail 109 of 200 heists.
- Surprise: a display case hides the tile north-west of it from the 3D camera unless it sits on a room's bottom row, so the test museum's case moved rather than touching the cutaway (#50's area).
- Doors: staff leave doors as they found them (Chaya). `occupied()` in `door.ts` counts staff, so they hold a doorway open only while in it and cannot be shut in.
- SPEC section 5 row: night staff are an exception to the two-answer rule, approved by Andy.
