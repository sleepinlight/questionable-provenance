// Rules only (SPEC.md section 9). No DOM, no Math.random, no clock.
// Entry point: step(state, action) returns the new state and a list of events.
// Everything outside src/sim imports from this file.

export type * from './types.ts';
export { step, check, challengeFor, getawayStarts, heistOver, legalActions, forecast, type StepOptions, type WatcherForecast } from './step.ts';
export { crewSize, newState, parseMuseum, type Museum, type MuseumDraft } from './museum.ts';
export { handMadeIds, handMadeMuseum, savedIds } from './museums/index.ts';
export { playerView, nextTurn, type PlayerView, type CoveredTile, type GuardSighting, type NpcSighting, type NextTurn } from './view.ts';
export { moveOptions, reachOptions, type MoveOption, type ReachOption } from './preview.ts';
export { abilityChoices, actionChoices, actionTiles, tileAnswer, type AbilityChoice, type ActionChoice, type TileAnswer, type TileClick } from './choices.ts';
export { canWin, crewCount, crewKey, crewReport, planAnswers, winningCrews, type CrewReport, type PlanAnswer } from './crews.ts';
export { score, type Score } from './score.ts';
export { renderText, type TextOptions } from './text.ts';
export { encodeReplay, decodeReplay, REPLAY_VERSION, type Replay } from './replay.ts';
export { hashValue } from './rng.ts';
export { allThieves, allMechanics, thiefDef, actionDef, actionCost, fixtureName, register, wireTrips } from './registry.ts';
export type { AbilityDef, Mechanic, ThiefDef, ActionDef, Challenge, FixtureDef, Ctx, Mover, Watch, Noise } from './registry.ts';
export { allWatches, canEnter, concealedFrom, targetSealed, evidenceAt, heavyCarry, inVan, passable, sees, pathTo, moveRange, terrainAt, inBounds } from './world.ts';
export { nightClock, policeCountdown, policeHere, exits } from './alarm.ts';
export { travel, travelRoute, type TravelOrder, type TravelResult, type TravelStop } from './travel.ts';
export { DIRS, DELTA, add, same, walk, chebyshev } from './grid.ts';
/** The rules numbers (SPEC.md sections 3 and 4), for callers outside src/sim. */
export { laserCut, laserLive } from './mechanics/laser.ts';
export { doorLocked } from './mechanics/electronic-door.ts';
export * as tuning from './tuning.ts';
