# #101 Hand-made museums 2 and 3

- Built (museum 2, The Verrall Collection): a camera sweeping a colonnade, so
  the columns decide which tiles each sweep reaches; a laser across the only
  gap in a partition spine, with the long way round past the gallery patrol;
  a guard posted over the picture; both street doors locked, so a forced door
  is the loud fallback. Museum 3 follows in its own pull request.
- Built: a fairness test over every hand-made museum (no room feature next to
  a door; every floor tile reachable by thieves and guards), beside #176's
  no-camping test and the 3D cutaway test, which also loop over every museum.
- Proved: the fun report (crew spread 10 of 20, two ways in, waiting 6 turns),
  two checked-in ghost wins (one per street door), a clean 5,000-heist fuzz,
  the text rendering and 3D screenshots of the case and heist screens.
- Surprised: every metric read from the bot's wins (ghost rate, heist length,
  clumsy hands) swings by a third between layouts that differ by one guard,
  because only 3 to 6 distinct routes are found. Moving the gallery guard 2
  tiles took waiting from 8 turns to 6.
- Not finished: ghost rate, heist length and clumsy hands sit just outside
  their ranges on 3 wins; museum 3.
