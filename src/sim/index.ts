// Rules only (SPEC.md section 9). No DOM, no Math.random, no clock.
// Entry point: step(state, action) returns the new state and a list of events.
// Everything outside src/sim imports from this file.

export type * from './types.ts';
export { step, check, legalActions, forecast, type WatcherForecast } from './step.ts';
export { newState, parseMuseum, type Museum, type MuseumDraft } from './museum.ts';
export { handMadeIds, handMadeMuseum } from './museums/index.ts';
export { playerView, nextTurn, type PlayerView, type GuardSighting, type NextTurn } from './view.ts';
export { moveOptions, type MoveOption } from './preview.ts';
export { renderText, type TextOptions } from './text.ts';
export { encodeReplay, decodeReplay, REPLAY_VERSION, type Replay } from './replay.ts';
export { hashValue } from './rng.ts';
export { allThieves, thiefDef, actionDef, register } from './registry.ts';
export type { Mechanic, ThiefDef, ActionDef, FixtureDef, Ctx, Mover, Watch, Noise } from './registry.ts';
export { allWatches, canEnter, passable, sharesTile, pathTo, moveRange, terrainAt, inBounds } from './world.ts';
export { DIRS, DELTA, add, same, walk } from './grid.ts';
// Rule numbers the crew card shows for thieves and actions the simulation has
// not registered yet (src/crew). Registered ones read their ActionDef instead.
export { ACTION_AP, AP_PER_TURN, DRAG_MOVE, MOVE, NOISE, PICK_AP, SWAP_AP } from './tuning.ts';
