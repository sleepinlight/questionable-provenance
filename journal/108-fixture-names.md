# #108 Hover hints name fixtures

- Built: a `name(f)` on every `FixtureDef`, set in each fixture's mechanic file
  ("electronic door", "locked door", "display island"), read through
  `fixtureName` from `src/sim/index.ts`. The heist screen's hint now opens with
  what the crew knows is on the tile (a guard in sight, a fixture by its name, the
  piece), and its actions use their `actionChoices` label instead of the action
  kind. A known fixture within a move's tiles, such as a terminal, is named without
  the reach message; one farther away gets the name and the reach message. The 3D
  board note shows one line per part.
- Proved: a Playwright case hovering museum 1's far lobby door from the van, which
  reads "Door. Out of Safecracker's reach this move (4 tiles)."; two existing cases updated to the new
  wording. 3D screenshots of a terminal, a camera and an electronic door, taken with
  the Hacker test wing copied into the museums folder for the run only.
- Surprised: the 3D note had always run its click and right-click lines together
  (`white-space: nowrap`), which the new first line made obvious.
- Not done: the hint does not say an action is paid every turn; the card does.
