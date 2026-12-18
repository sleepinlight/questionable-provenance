# 35: The van is a safe space; Muscle drag fixes

- Built: SPEC.md 3.1 and 3.7 now say the van is a safe space (Andy and Chaya's decision in the Space). Thieves share van tiles, and the van blocks sight like a wall. Guards never step onto it, so they path round it, and nobody drags a body into it. In `src/sim`, the van is opaque terrain that `passable` closes to guards, and a new `sharesTile` lets a move or drag end on a thief only in the van. This fixes #26.
- Safe from sight comes free: cones never include an opaque tile, so no tile in the van is ever watched, and nothing needs a concealment rule. Safe from arrest is only in the spec, because arrests arrive with the alarm in #6.
- Drag: `drag.options` now lists every path of 1 or 2 steps for each body next to the Muscle. `drag.check` follows the body as it moves, so doubling back onto it is refused. The random bot's own drag workaround from #4 is gone.
- Proved: 66 unit tests, with new ones for each van rule and both drag bugs. The 5,000-heist fuzz is clean (it had 14 overlap failures before), the checked-in replay still wins on turn 8 so nothing needed re-recording, and the museum 1 flat and 3D browser tests pass (6 of 6).
- Surprised: any drag out of the van pulls the body onto the van tile the Muscle just left, so with guards kept off the van, the Muscle cannot drag at all from inside it.
- Not finished: both views draw each thief at its tile's centre, so thieves sharing a van tile are drawn on top of each other. That belongs to the view issues.
