# 209 Mini-game switches screen

- Built a small screen at `?switches`: the master switch for all mini-games and one switch per built game, so Andy can turn games off before a demo without address words.
- Each flip calls #205's `minigameFlags` with the same address word it stands for, so the screen saves exactly what `?minigame-pins=off` would and the storage needed no change.
- Game rows come from `GAMES`, the one list of built games, so each game PR adds its own row. Main has none yet, so the screen says so.
- Proved it with `tests/switches.spec.ts`: every row flips and saves, and the title's setting row follows the master switch. Ran it again on a scratch merge of #207 and #208 to see real game rows.
- Surprise: #207 and #208 conflict in `games.ts` with each other (one entry each); the board's stack order will need one of them to merge the other.
- Not done: no link from the title on purpose, and switches live only in the browser they are flipped in, because the game has no backend.
