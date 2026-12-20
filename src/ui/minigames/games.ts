// Every mini-game, keyed by the challenge's game name (SPEC.md 3.11). Each
// game is one file in games/, named for that game name, such as games/pins.ts,
// whose default export is its GameDef; adding a game file adds it here with no
// edit. games/ holds only game files: every non-test file there loads as a
// game and must default-export a GameDef, so helpers shared by games go in
// game.ts. A name with no game counts as a clean win, so a mechanic can offer
// a challenge before its game is built.
//
// import.meta.glob is resolved by Vite and Vitest.

import type { GameDef } from './game.ts';

const files = import.meta.glob<GameDef>(['./games/*.ts', '!./games/*.test.ts'], { eager: true, import: 'default' });

export const GAMES: Record<string, GameDef> = Object.fromEntries(
  Object.entries(files).map(([path, game]) => [path.slice('./games/'.length, -'.ts'.length), game]),
);
