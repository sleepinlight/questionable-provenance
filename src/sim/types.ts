// State, action and event types for the simulation. Everything here is plain
// serializable data (SPEC.md section 9).
//
// Mechanics add their own fixture and event shapes without editing this file,
// by augmenting FixtureKinds and EventKinds from their own file:
//
//   declare module '../types.ts' {
//     interface FixtureKinds { camera: { facing: Dir; sweep: number } }
//     interface EventKinds { cameraLooped: { camera: string } }
//   }

export interface Point {
  x: number;
  y: number;
}

/** Compass directions. North is up the screen (y decreasing). */
export type Dir = 'N' | 'E' | 'S' | 'W';

/** Base tile types. Doors, cases, vents and the like are fixtures on a floor tile. */
export type Terrain = 'floor' | 'wall' | 'ground' | 'street' | 'hedge' | 'van';

/** A thief kind, such as "muscle". Each thief mechanic registers one. */
export type ThiefKind = string;

export interface Room {
  id: number;
  name: string;
}

/** The fixed part of a museum: never changed by step(). */
export interface MuseumMap {
  /** Seed or hand-made museum id, such as "museum-1". */
  id: string;
  name: string;
  width: number;
  height: number;
  /** Row-major, index y * width + x. */
  terrain: Terrain[];
  rooms: Room[];
  /** Row-major room id per tile, or -1 outside any room (grounds, street, walls). */
  roomOf: number[];
  target: TargetInfo;
}

export interface TargetInfo {
  weight: 'light' | 'heavy';
  title: string;
  artist: string;
  year: string;
  note: string;
}

/** Fixture shapes by kind. Mechanics augment this interface. */
export interface FixtureKinds {}

/** A fixture on the board: a door, a display case, later cameras, lasers, vents. */
export type Fixture = {
  [K in keyof FixtureKinds]: { id: string; kind: K; pos: Point } & FixtureKinds[K];
}[keyof FixtureKinds];

export type FixtureKind = Fixture['kind'];

export interface Thief {
  kind: ThiefKind;
  pos: Point;
  ap: number;
}

/** patrol: follows its route. investigate: walks to a noise. look: looks around for one turn. */
export type GuardMode = 'patrol' | 'investigate' | 'look';

export interface Guard {
  id: string;
  pos: Point;
  facing: Dir;
  /** Waypoints walked in a loop. A single waypoint is a fixed post. */
  route: Point[];
  /** Index in route of the waypoint the guard is walking to. */
  routeIndex: number;
  /** Facing kept at a fixed post (route of one waypoint). */
  postFacing: Dir;
  mode: GuardMode;
  /** Where an investigating guard is going. */
  investigate: Point | null;
  subdued: boolean;
}

export type HeistStatus = 'playing' | 'won' | 'lost';

export interface State {
  /** Shared between states and never mutated. */
  map: MuseumMap;
  seed: string;
  /** Seeded generator state (see rng.ts). */
  rng: number;
  /** Starts at 1. */
  turn: number;
  status: HeistStatus;
  crew: Thief[];
  guards: Guard[];
  fixtures: Fixture[];
  /** Where the target lies, or null while a thief holds it. */
  target: { at: Point | null; holder: ThiefKind | null };
}

/**
 * A player action. One generic shape so that replays encode any mechanic's
 * actions without a per-action format: kind names the action, the other fields
 * are its arguments.
 */
export interface Action {
  kind: string;
  /** The thief acting. Absent for "end". */
  thief?: ThiefKind;
  /** A target tile: a door, a case, a guard. */
  at?: Point;
  /** Steps walked, for moves and drags. */
  path?: Dir[];
  /** A target id, for mechanics that need one. */
  id?: string;
}

/** Event shapes by type. Mechanics augment this interface. */
export interface EventKinds {
  /** A thief walked these tiles, start excluded. */
  moved: { thief: ThiefKind; from: Point; path: Point[] };
  knocked: { thief: ThiefKind; at: Point };
  targetTaken: { thief: ThiefKind; at: Point };
  /** A loud action. guards lists the guards who heard it. */
  noise: { at: Point; radius: number; cause: string; guards: string[] };
  /** A guard walked these tiles in the security phase, start excluded. */
  guardMoved: { guard: string; from: Point; path: Point[]; facing: Dir };
  /** A guard turned in place, to look around or to face its post. */
  guardTurned: { guard: string; facing: Dir };
  /** A guard heard a noise and will walk to it. */
  guardAlerted: { guard: string; toward: Point };
  /** A guard went back to its patrol. */
  guardResumed: { guard: string };
  /** A thief was seen. by is a guard or camera id. */
  seen: { thief: ThiefKind; by: string; at: Point };
  turnEnded: { turn: number };
  turnStarted: { turn: number };
  /** The thief holding the target reached the van. */
  won: { thief: ThiefKind };
  /** Issue #2's stand-in for the alarm: a thief who is seen loses the heist. */
  lost: { reason: 'seen' };
}

export type SimEvent = {
  [K in keyof EventKinds]: { type: K } & EventKinds[K];
}[keyof EventKinds];

export interface StepResult {
  state: State;
  events: SimEvent[];
}
