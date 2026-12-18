# 100: The Hacker switches off a laser line

- Built: a `cut` action for the Hacker. From a terminal wired to any tile of a laser line she switches off the whole line, for 1 AP every turn, with the same hold rules as a looped camera. `laser.ts` exports `cutLine`, which holds every tile of the line; `hacker.ts` calls it and never sets `cut` itself.
- A laser tile is now a terminal device: it carries `hacked`, so `wire`, `release` and `lapse` in `terminal.ts` accept it with no other edit. `cut` stays the field the views draw. The hold sets it and letting go clears it, the way an electronic door's `locked` flips, so it is never stale when she moves.
- A cut lapses in the laser's own security phase, which runs after the guards walk. Guards walk through beams anyway, and the beam is back before the alarm triggers are asked, so a thief left standing in it trips the alarm.
- Proved: four tests in `hacker.test.ts` on `src/sim/test-museums/laser-cut.txt`: the whole line from one wired tile, holding and lapsing with the cycle still running, letting go when she moves, and a replay won as a ghost that is refused at the beam without the cut. The fuzz is clean on that museum (3,000 heists, 528 cuts), the skylight museum and the Hacker test museum.
- Surprise: nothing in the views needed to change; they already drew `cut`.
- Not done: no hand-made museum uses a wired laser yet (#101).
