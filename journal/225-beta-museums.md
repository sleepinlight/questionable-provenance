# 225: beta marks on the title screen

- Built: the title screen marks four of the six saved museums "beta". The two vetted for Andy's demo, The Calstead Collection (quick-normal-3) and The Lormere House (afternoon-normal-0), keep a plain row.
- The one list of vetted ids sits beside `savedMuseums` in `src/ui/seeds.ts`, which hands the title a `beta` flag per museum; the title only renders it.
- Picked from the scheduled fun report on main a4a8b9a: Lormere has the fewest and mildest findings (10 of 20 crews, 4 turns of waiting, 12 turns left on the clock); Calstead is the best short heist (13 crews, two guards, laser, vent, skylight and electronic door). quick-easy-0 had no bot win at all.
- Proved by the extended `savedMuseums` unit test, the title browser test (four marks, none on Calstead), and a screenshot read against the sheet style.
- Surprise: every saved museum's fun findings share the same root, a grounds guard pacing by the van, which #224 fixes.
- Not done: the list order is unchanged (smallest and easiest first), so the demo picks sit second and fifth.
