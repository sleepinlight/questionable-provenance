// Every mini-game, keyed by the challenge's game name (SPEC.md 3.11). A name
// with no game here counts as a clean win, so a mechanic can offer a challenge
// before its game is built.

import { dial } from './dial.ts';
import { fake } from './fake.ts';
import type { GameDef } from './game.ts';
import { lift } from './lift.ts';
import { pins } from './pins.ts';
import { RUN } from './run.ts';
import { wires } from './wires.ts';

export const GAMES: Record<string, GameDef> = { dial, fake, lift, pins, run: RUN, wires };
