# 7: Hacker, cameras, terminals, electronic doors

- Built: `hacker.ts` (the thief, terminals `D`, the security terminal `S`, the `wire` header, and the actions loop, override and monitors), `camera.ts` (`C`, a `camera` header with one or two sweep facings, a 6-tile cone through `sightLine`) and `electronic-door.ts` (`E` locked, `U` unlocked). Each fixture has a drawing in both views, and the 3D sheet draws a terminal's wiring as dashed lines to the devices the crew knows.
- Effects are held: 1 AP a turn (`perTurn` on `ActionDef` and `ActionChoice`) covers that turn's security phase and the next player phase. A device lets go at the start of the first phase nobody paid for, before guards walk. Moving ends everything, and so does starting another effect.
- The monitors are a `State.monitors` turn that `guardInView` reads, so the view, guard markers and footsteps agree. The architecture thread asked for this. It is a small core edit: `types.ts`, `museum.ts` and `sight.ts`.
- Proved: 17 tests in `hacker.test.ts`, and `src/sim/test-museums/hacker.txt`, where the gallery door lies on both camera facings. The checked-in replay wins as a ghost, and the same route without loops is seen by the camera and starts the alarm. Fuzz is clean on the test museum and on museum 1 with every Hacker crew.
- Surprise: #77 took `Q` and a test fixture took `Y`, so terminals are `D` and the security terminal `S`. An electronic door stores `locked` as it is now, beside `resting`, so the views draw it without working out the hold rule.
- Chaya decided thieves may peek through electronic doors, so `peek` in `door.ts` now accepts them too.
- Not done: switching off lasers (#100, after #93) and the log-in mini-game (#73).
