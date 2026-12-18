# 31: Fun report: heist length row

- Built: a "Heist length" row in `node tools/qp.mjs fun`, the median turns of the bot wins found on each museum against Andy's target of 18 to 25 turns, and a "Heist length: night clock" row for 5 to 10 turns left, not yet measurable until #6 adds the clock. It replaces the old "Waiting: night clock" row, which held the same two ranges.
- Tutorial museums: SPEC 6.1 makes every hand-made museum part of the tutorial, so their range reads "flagged only on tutorial museums". The pull request check still fails only when a museum cannot be won.
- Proved: museum 1 reads a median of 9 turns over 5 wins, flagged out of range, and the command exits 0. A unit test uses wins of 8, 20 and 22 turns: the median, 20, passes where the mean, 16.7, would not.
- Surprised: the search bot looks for the fastest wins, so this median reads short. A person's heists will run longer; playtest replays are the better source once people record them.
- Not finished: the two minor review notes on #30 (41 crews against a 60-search budget once six thieves exist; close calls counting guard moves that glimpse a thief) are untouched.
