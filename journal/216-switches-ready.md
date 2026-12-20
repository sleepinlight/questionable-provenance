# 216 Switches screen: title link and ready games

- Added a small "Mini-game switches" link under the collection on the title screen.
- Added `GameDef.ready` in `game.ts`, absent meaning not ready. The switches screen lists only ready games, and the Forger's check starts not ready.
- My own call, logged for Andy: a game that is not ready also stays off when all mini-games are on, unless its own switch is given (`?minigame-fake=on`). Without this, turning on "All" would start a game the screen has no switch for. `gameSwitch` in `setting.ts` is the one place that decides it.
- Proved it in the browser tests: the title link opens the screen; with all mini-games on, the not-ready Forger's check is sent clean. A scratch build with the Forger's check marked ready showed its row and made that test fail as it should.
- Surprise: the Forger's existing tests opened the game with `?minigames=on` alone, so they now pass `&minigame-fake=on` too. The open game PRs' tests will need the same until their games are marked ready.
- Not done: no game is marked ready; each game's thread does that after its MacBook playtest.
