# 38: Thieves sharing a van tile stand side by side

- Built: one rule, `crowdOffset` in `src/ui/palette.ts`, places thieves who share a tile: two stand left and right, three in a triangle, all inside their own tile. The 3D view places them there, and a walk steps off its start spot and onto its end spot during its first and last tiles. Per Andy, the flat view only got the smallest fix: smaller tokens at the same offsets.
- Clicking a shared tile selects the next thief there, so each one stays reachable from the board as well as from the crew bar.
- Proved: a Playwright test moves the Safecracker onto the Muscle's van tile and checks that two clicks there select each in turn. Screenshots show both views. Unit tests, the build and the browser tests pass.
- Not finished: only the Muscle and Safecracker exist in the simulation, so three on one tile is untested in the game.
