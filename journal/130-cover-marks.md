# 130 Cover marks: show low cover on screen

- Built: the player's view now lists covered tiles (`PlayerView.covered`): each tile only cover hides from a guard or camera the crew can see, the bench or island hiding it, the watcher, and a note. Guards and cameras report covered tiles through `coneWatch` in world.ts, which shares `coverOf` with `sightLine`, so the list and the tint can never disagree. The note's wording lives with the rule, in `coverNote` on the low fixture.
- Both views draw a small closed eye on each covered tile, and hovering it shows the note ("hidden behind the bench: too far to see over"). The legend explains the mark. Andy took my recommendation of both a mark and a hover line.
- Left out of the list: tiles another visible guard still sees, benches the crew has not found, and guards the crew cannot see (fog of war).
- Proved it: a unit test for the list (listed at 4 tiles, not at 3, not when a second guard sees the tile, not for an off-plan bench, not for an unseen guard), screenshots of both views on a scratch museum with a guard 5 tiles from the tile behind a bench (not committed), the fuzz, and the browser tests.
- Surprise: no shipped museum has a bench far enough from a patrol to show the mark yet; #81 will be the first.
- Not done: the next-turn forecast shows no cover marks. Its hatching still shows on a covered tile a guard will see next phase, next to the mark.
