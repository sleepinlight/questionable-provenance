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
  /** Where the target starts. Hunting guards sweep toward it (3.6). */
  targetAt: Point;
  /** Turns on the night clock when the museum sets them, such as a saved generated museum's difficulty (3.2); absent, the clock scales with map size. */
  clock?: number;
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
  [K in keyof FixtureKinds]: {
    id: string;
    kind: K;
    pos: Point;
    /** A wired fixture's mini-game was fumbled past what it forgives (3.11). Set once, never cleared; absent until then. */
    tripped?: true;
  } & FixtureKinds[K];
}[keyof FixtureKinds];

export type FixtureKind = Fixture['kind'];

/** Shapes of people who are neither crew nor security, by kind. Mechanics augment this interface, as they do FixtureKinds. */
export interface NpcKinds {}

/**
 * Someone on the board who is neither crew nor security, such as night
 * staff. They walk through ctx.walk like guards and block tiles like guards
 * (canEnter); everything else about them belongs to their mechanic.
 */
export type Npc = {
  [K in keyof NpcKinds]: { id: string; kind: K; pos: Point; facing: Dir } & NpcKinds[K];
}[keyof NpcKinds];

export type NpcKind = Npc['kind'];

export interface Thief {
  kind: ThiefKind;
  pos: Point;
  ap: number;
}

/**
 * patrol: follows its route. investigate: walks to a noise or a glimpse.
 * look: looks around for one turn, the end of investigating. hunt: the alarm
 * is on (3.6).
 */
export type GuardMode = 'patrol' | 'investigate' | 'look' | 'hunt';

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
  /** Where the guard is heading off its route: a noise, a glimpse, or a hunting guard's goal. */
  investigate: Point | null;
  subdued: boolean;
  /** This guard has given its one benefit of the doubt (3.3): any later sighting starts the alarm. */
  doubted: boolean;
  /**
   * Surprised up close by a thief while the crew could not see it (3.3): it
   * glimpsed instead of a close look, and gets no close look until its next
   * security phase starts.
   */
  startled: boolean;
  /** A hunting guard with no sighting to chase sweeps the target, then the doors to the outside: index of its sweep goal. */
  sweep: number;
}

/** The alarm, once started (3.6). It never stops. */
export interface Alarm {
  /** Turns until the police arrive. */
  police: number;
  cause: AlarmCause;
}

/**
 * What can start the alarm. Mechanics add causes by augmenting this
 * interface, as they add events, and start the alarm from an alarmTrigger
 * hook (registry.ts).
 */
export interface AlarmCauses {
  'close look': true;
  'second sighting': true;
  camera: true;
  evidence: true;
  'night clock': true;
}

export type AlarmCause = keyof AlarmCauses;

/** getaway: the police have arrived and the listed thieves run for the van (3.6); only their runs are legal. */
export type HeistStatus = 'playing' | 'getaway' | 'won' | 'lost';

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
  /** Night staff and other people who are neither crew nor security. */
  npcs: Npc[];
  fixtures: Fixture[];
  /** Where the target lies, or null while a thief holds it. */
  target: { at: Point | null; holder: ThiefKind | null };
  /** Turns left on the night clock (3.2). At zero the alarm starts. */
  clock: number;
  /** Null until the alarm starts (3.6). */
  alarm: Alarm | null;
  /** Thieves arrested and removed from the crew, in order. */
  arrested: ThiefKind[];
  /**
   * Who sees which thief now. A sighting happens when a thief comes into a
   * watcher's view; while it stays in view it is the same sighting (3.3).
   */
  inView: { by: string; thief: ThiefKind }[];
  // What the crew knows (3.10). The rules never read these; playerView does.
  /** Ids of rooms a thief has seen into. */
  surveyed: number[];
  /** Ids of fixtures the crew knows: on the plan, or seen. */
  known: string[];
  /** Where each guard was last seen by the crew. */
  lastSeen: { guard: string; pos: Point }[];
  /** Footstep ripples from the last security phase (3.10). */
  footsteps: Point[];
  /** Door tiles peeked through this turn: the crew sees from them until the turn ends. */
  peeks: Point[];
  /**
   * The turn the crew watches every guard on the security monitors (3.10),
   * through that turn's security phase, or 0. Set by the Hacker's mechanic.
   */
  monitors: number;
  /**
   * The getaway chase is on for this heist (3.6): the police arriving starts
   * it instead of ending the heist. Absent means off, as before the chase was
   * built; the heist screen sets it from the chase's feature switch, and
   * replays record it.
   */
  chase?: boolean;
  /** During the getaway, the thieves still to run for the van, in the order they run. Absent otherwise. */
  runners?: ThiefKind[];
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
  /**
   * Missed attempts at the action's mini-game before the player won it
   * (3.11). Absent means none: a screen leaves it out on a clean win, since
   * check() refuses 0 and a replay keeps whatever count it is given. Only
   * actions with a challenge take it; it never changes the AP the action costs.
   */
  fumbles?: number;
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
  /** Night staff (or another npc) walked these tiles in the security phase, start excluded. */
  npcMoved: { npc: string; from: Point; path: Point[]; facing: Dir };
  /** A guard turned in place, to look around or to face its post. */
  guardTurned: { guard: string; facing: Dir };
  /** A guard heard a noise, or glimpsed a thief, and will walk to it. */
  guardAlerted: { guard: string; toward: Point };
  /** A guard went back to its patrol. */
  guardResumed: { guard: string };
  /** A thief came into a guard's or camera's view. by is its id. */
  seen: { thief: ThiefKind; by: string; at: Point };
  /** A guard saw a thief from 3 to 5 tiles and gives the benefit of the doubt once (3.3). */
  glimpsed: { thief: ThiefKind; by: string; at: Point };
  /** The alarm started (3.6). at is the sighting or evidence that started it. */
  alarm: { cause: AlarmCause; by: string | null; at: Point | null };
  /** A hunting guard, or the police, arrested a thief, who leaves the board. */
  arrested: { thief: ThiefKind; by: string; at: Point };
  /** The police countdown reached zero. */
  police: { turn: number };
  /** The police arrived with the chase on (3.6): these thieves run for the van, in this order. */
  getaway: { runners: ThiefKind[] };
  turnEnded: { turn: number };
  turnStarted: { turn: number };
  /** The thief holding the target reached the van. */
  won: { thief: ThiefKind };
  /** The heist is lost: the holder or the whole crew arrested, or the police arrived (3.7). */
  lost: { reason: 'arrested' | 'police' };
}

export type SimEvent = {
  [K in keyof EventKinds]: { type: K } & EventKinds[K];
}[keyof EventKinds];

export interface StepResult {
  state: State;
  events: SimEvent[];
}
