# #10 Museum generator

- Built `src/gen/`: a seeded floor plan (corridor, hall, lobby, column rooms, a notch and a stepped outline), furniture to the room features rules, guards, ways in, vans and plan omissions, written as museum text and parsed like a hand-made museum. Three sizes and three difficulties live in `tuning.ts`; any seed that is not a hand-made id now plays a generated museum, so the "same map every time" report is gone.
- The viability check walks tiles, not a hand-made graph: clean answers come from the rules themselves (`cleanWorks`, `concealedFrom`, `passable`, quiet hops), so a new mechanic needs no edit here.
- Travel orders plan on `knownState` and stop on a blocked move; museums can park the van at 2 or 3 places (`vans`, replay `v<n>`).
- Proved with `node tools/qp.mjs gen` (300 museums per preset, every preset generates), bot confirmation on a sample, fuzz runs on three generated museums, unit tests, and screenshots.
- Surprise: the Grifter and the Acrobat answer cameras and lasers only for themselves, and the target's case needs the Safecracker or the Forger at it. So a camera on every route always demands the Hacker, a camera at the front door shuts that way in for every trio, and the Acrobat, Grifter and Muscle never decide whether a trio passes the graph check. Passing sets come out as 7, 10 or 13 trios.
- Not finished: more variety in passing sets needs a rules call (Chaya); game night throws away about 98% of draws at the floor plan, cheaply; the case screen still has no van choice (#96).
