# 71: mini-game overlay, setting and feature flags

- Built in two pull requests at Chaya's request: first the shared overlay, the On / Relaxed / Off setting and the feature flags (`src/ui/minigames/`), then "Set the pins" on top.
- The flags are a master switch (`?minigames=on|off`) and one switch per game name (`?minigame-<game>=on|off`), saved in the browser, so Andy can flip any game on the live site without a deploy. The master switch ships off, so with it off every action is sent clean and play matches main.
- The heist screen gets each click's challenge from `tileAnswer` (a new `challenge` field on `TileClick`), so it never calls the full-truth `challengeFor`.
- One input API serves every game: `press(t, at?)`, `drag?`, `key?`, and a solver that returns a wait, a click or a drag. The dial, lift, wires, fake and chase threads asked for these in parallel, and one shape covers all of them.
- `Challenge.once` (no retry) went in here for the getaway chase, so #76 doesn't need a second edit to the shared type.
- Proved with Playwright: with the flag off, the title has no setting and a pick is sent clean in the 3D view; the switches persist; a game switched off alone is sent clean.
- Surprise: undo already covers only moves, which never open a mini-game, so "undo never covers a mini-game" needed no code.
- Part 2, "Set the pins": the puzzle comes from the challenge seed alone, a press is judged at the moment it's made, and the solver works out each crossing exactly. Levels 1 to 3 change pins, window and time. A fumble is the timer running out; a miss only drops a pin.
- Proved with Playwright: the solver wins every level, the same seed draws the same pins and another seed doesn't, a pick with two fumbles sends `f2` (recorded), and a wired game trips on its third fumble.
- Surprise: in 3D the board redrew every frame just to spin the selection ring, which made timed presses land late. While a game is open the board now gets no selection, so it stops drawing.
- Not done here: the steady hands share line (SPEC 7) has no issue of its own yet.
