# 141: fogged move preview and reach outline

- What the crew knows is defined once: `knownState(state)` in `src/sim/view.ts` (guards and staff in sight, fixtures on the plan or seen). `playerView` is built from it.
- The move rule in `mechanics/crew.ts` owns the movement search. It judges a player's path on what the crew knows: a path clear as far as they know is legal, and something unseen stops the thief on the last free tile, spends the AP and emits `moveBlocked` (Chaya's option A). Bots get the same rule's options on the full truth, so they never hit the stop.
- `moveOptions` and `reachOptions` no longer search: they ask the move rule's options on `knownState`, so nothing unseen shapes the outline.
- The heist screen's two-move hint no longer checks the real board (architecture's finding). The watched tint and the next-turn forecast now play out on `knownState` too, so a cone never stops at a wall or feature the crew has not seen.
- Chaya then asked that screens ask the sim "what can I see" and "what can I do here" instead of combining sim calls in `clickAt`. That half (one sim answer per tile, rendered by `heist.ts`) waits for #157, #153 and #159 to land, by the board's order.
- Proved by rules tests with a three-thief crew (unseen guard, off-plan bench, a move stopped by an unseen guard, a tint past an off-plan column seen on the monitors), a Playwright hover test on a museum 1 replay, 226 unit tests, and fuzz runs of museum 1 (5,000, then 500) and the room-features museum (300).
- Surprise: the move rule listed its legal moves through the preview, so fogging the preview alone would have changed what the bots and `canWin` see.
- Not done: travel routes still read the full truth (#10 owns `travel.ts`).
