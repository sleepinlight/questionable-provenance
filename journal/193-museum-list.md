# 193: title screen lists the saved museums

- Andy deferred map generation and asked the title screen to list the available maps with size and difficulty, keeping but hiding the generation controls.
- The title now has a Museums list of the six saved museums by name, each with its size and difficulty at the right, smallest and easiest first. seeds.ts reads size and difficulty from the saved museum's id against the same SIZES and DIFFICULTIES lists the picker used.
- The random museum button and its pickers are behind a GENERATOR flag in title.ts, off, so the generator (#10, PR #181) can bring them back with one change. Seeds keep routing a random seed to its preset for the same reason.
- Tutorials and the daily heist are unchanged.
- Proof: a unit test of the list and its order, the title Playwright test (six museums, no Random museum, clicking The Vellgarth Museum opens quick-hard-0), and a screenshot.
