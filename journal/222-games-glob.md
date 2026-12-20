# 222 Mini-game list finds game files by itself

- Moved the six games (dial, fake, lift, pins, run, wires) and their unit tests into `src/ui/minigames/games/`. Each game file's default export is its `GameDef`, and its file name is the challenge's game name.
- `games.ts` now builds `GAMES` with `import.meta.glob` over `games/*.ts`, as `src/sim/mechanics/index.ts` does, so a new game is one new file and no list edit.
- Why a subfolder: globbing `src/ui/minigames/*.ts` would also load the overlay, its setting and the switches screen, which import `games.ts` back, and would need a list of files to skip.
- Proved it with every mini-game browser spec: each opens its game by its challenge name, so a misnamed file would play clean and fail its spec. Unit tests, build and fuzz also pass. No game plays differently and no `ready` marker changed.
- Surprise: the getaway game was exported as `RUN` and keyed `run` by hand; the file name now gives the key.
- Waited until #207, #208, #212, #213 and #215 had merged, since each edited the old list.
