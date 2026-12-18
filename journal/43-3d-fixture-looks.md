# 43: 3D view draws fixtures through per-kind looks; shared panel sizes

Built: doors and display cases moved out of `scenery.ts` and `sheet.ts` into `src/render3d/fixtures/`, one file per kind, loaded by glob like the mechanics. Each look builds a model (with the rooms it rises with, an `update` for its state, and the height the target rests at) and may draw a floor-plan symbol on the sheet. `Scenery` keeps one map of models by tile and knows no kind. A kind with no look gets a plain square on the sheet. Shared meshes moved to `mesh.ts`. The 3D view reads mechanic events by their fields (a guard moved along a path, a thief acting at a tile), as the flat view does since #42. `PANELS` in `src/ui/palette.ts` replaces the two copies of the panel sizes in the flat view and the 3D camera. Both fixture globs now skip test files (from the #44 review).

Proved: unit tests, build, 2,000-heist fuzz clean, fun report, all 14 browser tests. 3D captures of five museum 1 states (start, door picked, door forced and body dragged, case cracked and piece taken, case smashed) are pixel-identical to main. A drag played live in 3D ends in the right replay with no page errors.

Surprised: the sheet redraw key only tracked doors; it now uses all fixtures, which costs nothing because fixture objects change only when a rule changes them.

Not done: `heist.css` still sets `--dock` separately from `PANELS`. `choices()` offers at most two tile actions per tile, which the Hacker's terminals will outgrow (#48). Selecting a teammate on a van tile in move range needs the crew bar or number keys, since a click there moves.
