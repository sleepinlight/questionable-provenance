// The mechanics registry. Each thief and each obstacle is one file in
// src/sim/mechanics/ that calls register() when it loads; mechanics/index.ts
// loads every file in that folder, so adding a mechanic edits no core file.
//
// A mechanic declares what it adds (a thief, fixtures, actions, museum header
// keywords) and fills in only the hooks it needs. The core calls hooks in
// order of mechanic id, so results never depend on load order.

import type { Action, AlarmCause, Dir, Fixture, FixtureKind, Guard, Point, SimEvent, State, Thief, ThiefKind } from './types.ts';
import type { MuseumDraft } from './museum.ts';
import type { PlayerView } from './view.ts';

/** Something that moves on the board: fixtures use this to decide what blocks whom. npc is night staff and the like (State.npcs). */
export type Mover = { type: 'thief'; kind: ThiefKind } | { type: 'guard'; id: string } | { type: 'npc'; id: string };

/** Tiles one guard, camera or other watcher sees right now. */
export interface Watch {
  by: string;
  tiles: Point[];
  /** Tiles the watcher would see but for cover (3.3), with the id of the fixture giving it. */
  covered?: { at: Point; fixture: string }[];
}

/** One reason to start the alarm now. at is what set it off; chase is where hunting guards head (a thief seen), or null to sweep. */
export interface AlarmTrigger {
  cause: AlarmCause;
  by: string | null;
  at: Point | null;
  chase?: Point | null;
}

export interface Noise {
  at: Point;
  radius: number;
  cause: string;
}

/**
 * Handed to hooks that change state. ctx.state is a private copy that hooks
 * mutate in place; step() returns it as the new state.
 */
export interface Ctx {
  readonly state: State;
  emit(event: SimEvent): void;
  /** Make a noise: emits the event and tells every mechanic's onNoise. */
  noise(noise: Noise): void;
  /**
   * Walk a thief, guard or npc along path, one tile at a time. After each tile a
   * walking guard or npc faces the way it stepped, onStep runs, the heist is won if
   * the target's holder is on the van, and every thief is checked against
   * everything watched (3.3). Stops early when the heist ends or the next
   * tile cannot be entered. Emits moved, guardMoved or npcMoved for the tiles walked,
   * then any seen, lost or won. Returns the tiles walked.
   */
  walk(mover: Mover, path: readonly Dir[], onStep?: (from: Point) => void): Point[];
  /** Check every thief against everything watched now. Call after anything that changes what is watched without a walk, such as a guard turning. */
  sweep(): void;
  /** Arrest a thief (3.6): it leaves the crew, and the heist is lost if it held the target or was the last one. */
  arrest(thief: ThiefKind, by: string): void;
  /** True once the heist has been won or lost. */
  over(): boolean;
  /** Seeded random number in [0, 1). The only randomness the rules may use. */
  random(): number;
}

export interface ThiefDef {
  kind: ThiefKind;
  /** One capital letter, used in replays (crew "MS") and the text rendering. */
  letter: string;
  name: string;
  move: number;
  /** Heavy loot: full speed, slow (HEAVY_CARRY_MOVE), or cannot carry. */
  heavy: 'full' | 'slow' | 'none';
  /**
   * Acrobatics (section 4): slips through lit laser lines and steps over low
   * room features such as benches and rope barriers, never glass. Fixtures
   * read it through thiefDef(mover.kind) instead of naming a thief.
   */
  acrobatic?: boolean;
  /** Abilities that are always on while they last, such as the Grifter's disguise. The card lists them with the skills. */
  abilities?: AbilityDef[];
}

/** An always-on ability: nothing to click, but it can be off, and the rules say why. */
export interface AbilityDef {
  /** Stable id, such as "disguise"; the card keys its icon by it. */
  key: string;
  label: string;
  note: string;
  /**
   * Why it is off now, as one sentence for the player, or null while it
   * works. It gets the player's view, so a reason can only use what the crew
   * knows and never names a guard or camera they have not seen.
   */
  off(view: PlayerView, thief: Thief): string | null;
}

export interface ActionDef {
  kind: string;
  /** Player-facing name, as the info card shows it, such as "Pick lock". */
  label: string;
  /** What it does, one sentence for the player. */
  note: string;
  /** Noise radius in tiles for a loud action; absent for a quiet one. */
  noise?: number;
  /**
   * Why no instance is possible when the thief could otherwise use it, such
   * as "stand next to a locked door." Static copy, so it never reveals what
   * the crew has not seen. Absent: "nothing here to use it on."
   */
  needs?: string;
  /** AP spent. */
  cost: number;
  /** AP spent on this instance, when it depends on what the action is aimed at. Absent: cost. */
  costOf?(state: State, action: Action): number;
  /** Paid again every turn to keep its effect going, such as the Hacker's camera loop. */
  perTurn?: boolean;
  /** Skills cannot be used while carrying loot (3.8). */
  skill: boolean;
  /** Thieves who may use it. Absent means every thief. */
  thieves?: ThiefKind[];
  /**
   * Why this action is illegal, or null if it is legal. The core has already
   * checked the thief exists, may use it, has the AP, and for skills is not
   * carrying.
   */
  check(state: State, action: Action, thief: Thief): string | null;
  /** Carry out a legal action on ctx.state. AP is already spent. */
  apply(ctx: Ctx, action: Action, thief: Thief): void;
  /** Every legal instance for this thief now, for bots and the interface. */
  options(state: State, thief: Thief): Action[];
  /**
   * The mini-game this legal instance opens before it happens (3.11), or
   * null when it opens none. Absent means the action never has one. Build
   * the result with challengeOn in mechanics/wiring.ts, which owns wiring.
   */
  challenge?(state: State, action: Action, thief: Thief): Challenge | null;
  /** Legal only during the getaway (3.6), when actions like it are the only legal ones: the run for the van. */
  getaway?: boolean;
}

/** A mini-game an action opens (3.11). The rules never measure time; the heist screen plays it and sends the fumble count. */
export interface Challenge {
  /** Which mini-game, such as "pins"; the screen keys its games by this. */
  game: string;
  /** 1 easy, 2 normal, 3 hard; taking a heavy target moves it one either way (HEAVY_LIFT_LEVELS), so a lift can be 0 to 4. */
  level: number;
  /** The fixture played on. Its wiring, and its trip, belong to it. Null for a game on no fixture, such as the getaway run. */
  fixture: string | null;
  /** Seeds the puzzle: the same fixture is the same puzzle for everyone (a hash of the museum seed and the fixture id). */
  seed: string;
  /** Wired to the alarm: one fumble more than `forgiven` trips it. */
  wired: boolean;
  /** Fumbles forgiven in one attempt on a wired fixture. */
  forgiven: number;
  /** One line for the info card, such as "Wired: third fumble trips the alarm." */
  note: string;
  /** No retry: the first fumble is final, as in the getaway chase (3.6). Absent means the player retries until a win. */
  once?: boolean;
}

/** True if this many fumbles on this challenge trip its fixture's wiring (3.11): the one home of the rule, for step and the overlay. */
export function wireTrips(c: Challenge, fumbles: number): boolean {
  return c.wired && fumbles > c.forgiven;
}

export type FixtureOf<K extends FixtureKind> = Extract<Fixture, { kind: K }>;

export interface FixtureDef<K extends FixtureKind = FixtureKind> {
  kind: K;
  /**
   * Map characters this fixture reads from the museum grid. Each returns the
   * new fixture's own fields; the tile under it is floor.
   */
  glyphs: Record<string, (draft: MuseumDraft, pos: Point) => Omit<FixtureOf<K>, 'id' | 'kind' | 'pos'>>;
  /** Character in the text rendering. */
  glyph(f: FixtureOf<K>): string;
  /** What the player calls it, in lower case, such as "electronic door" or "bench". */
  name(f: FixtureOf<K>): string;
  /** True if this fixture stops the mover entering its tile. */
  blocksMove?(state: State, f: FixtureOf<K>, mover: Mover): boolean;
  /** True if this fixture blocks sight through its tile. */
  blocksSight?(state: State, f: FixtureOf<K>): boolean;
  /**
   * Cover: true if this fixture hides the tile `to` from a viewer at `from`,
   * without blocking sight past it. sightLine (world.ts) asks it of fixtures
   * on `to` itself and on the last tile before `to` along the line, so a
   * fixture can hide whoever stands on it, behind it, or both. Every viewer,
   * guards, cameras and the crew, sees through sightLine, so cover applies
   * to all of them. Low room features hide what is behind them (3.3).
   */
  covers?(state: State, f: FixtureOf<K>, from: Point, to: Point): boolean;
  /** The margin note on a tile this fixture covers (3.3), such as "hidden behind the bench: too far to see over". */
  coverNote?(f: FixtureOf<K>): string;
  /** A thief next to it can peek through it while it is shut (3.10): doors, mechanical or electronic. */
  peekable?: boolean;
  /** Terrain, not an obstacle (3.1): room features. The plan never lists it as something to answer. */
  terrain?: boolean;
  /** True if the target on this fixture's tile cannot be taken yet. */
  sealsTarget?(state: State, f: FixtureOf<K>): boolean;
  /** True if this fixture is wired to the alarm now (3.11), so a third fumble on its mini-game trips it. Read only through wiring.ts's alarmWired. */
  alarmWired?(state: State, f: FixtureOf<K>): boolean;
}

/** Type-check a fixture definition against its own kind, for a mechanic's fixtures list. */
export function fixture<K extends FixtureKind>(def: FixtureDef<K>): FixtureDef<any> {
  return def as FixtureDef<any>;
}

export interface Mechanic {
  /** Unique id, such as "door" or "safecracker". Hooks run in id order. */
  id: string;
  thief?: ThiefDef;
  /** Each entry is a FixtureDef for its own kind: wrap each in fixture(). */
  fixtures?: FixtureDef<any>[];
  actions?: ActionDef[];
  /** Header keywords in the museum text format, such as "guard". */
  parse?: Record<string, (args: string, draft: MuseumDraft) => void>;
  /** Tiles watched right now. */
  watches?(state: State): Watch[];
  /**
   * A reason to start the alarm in this state, or null (3.6). The core asks
   * every mechanic after each tile walked and at the end of each turn, while
   * the alarm is off; the first answer in mechanic id order starts it.
   * Adding a trigger is adding one of these.
   */
  alarmTrigger?(state: State, watches: Watch[]): AlarmTrigger | null;
  /** Tiles holding evidence now (3.5): a guard or camera that sees one starts the alarm. */
  evidence?(state: State): Point[];
  /**
   * React to a watcher seeing a thief (3.3, 3.6): glimpses, close looks,
   * the alarm. fresh is true when the thief has just come into the
   * watcher's view; otherwise the same sighting goes on. surprise is true
   * when the watcher is a guard the crew could not see a moment before
   * (guardInView, 3.10), as when it comes through a door. The core has
   * already emitted seen for a fresh sighting.
   */
  onSighting?(ctx: Ctx, sighting: { by: string; thief: Thief; fresh: boolean; surprise: boolean }): void;
  /** True if watcher `by` ignores this thief, as guards ignore a disguised Grifter. */
  concealed?(state: State, thief: Thief, by: string): boolean;
  /**
   * Keep this guard in place for this security phase, facing the returned
   * way, as the Grifter's chat does; null leaves it to its usual business.
   * guard.ts asks every mechanic in id order before moving each guard, and
   * the first answer that is not null wins.
   */
  holds?(state: State, guard: Guard): Dir | null;
  /** React to a noise. Returns the ids of guards that heard it. */
  onNoise?(ctx: Ctx, noise: Noise): string[];
  /**
   * React to a thief, guard or npc entering a tile during a walk, such as a door a
   * guard opens. Called for every mechanic in id order after the tile is
   * entered, before anyone is checked against what is watched, so sight in
   * the same walk sees the change.
   */
  onEnter?(ctx: Ctx, mover: Mover, at: Point): void;
  /** Run this mechanic's part of the security phase. */
  securityPhase?(ctx: Ctx): void;
}

const mechanics: Mechanic[] = [];

export function register(m: Mechanic): void {
  if (mechanics.some((o) => o.id === m.id)) throw new Error(`mechanic ${m.id} registered twice`);
  const glyphs = new Set(mechanics.flatMap((o) => (o.fixtures ?? []).flatMap((f) => Object.keys(f.glyphs))));
  for (const f of m.fixtures ?? []) {
    for (const g of Object.keys(f.glyphs)) {
      if (glyphs.has(g)) throw new Error(`map character ${g} claimed twice`);
    }
  }
  const kinds = new Set(allActions().map((a) => a.kind));
  for (const a of m.actions ?? []) {
    if (kinds.has(a.kind) || a.kind === 'end') throw new Error(`action ${a.kind} registered twice`);
  }
  if (m.thief && allThieves().some((t) => t.letter === m.thief?.letter)) {
    throw new Error(`thief letter ${m.thief.letter} registered twice`);
  }
  mechanics.push(m);
  mechanics.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  thieves = mechanics.flatMap((o) => (o.thief ? [o.thief] : []));
  actions = mechanics.flatMap((o) => o.actions ?? []);
  fixtures = new Map(mechanics.flatMap((o) => (o.fixtures ?? []).map((f) => [f.kind as string, f as FixtureDef] as const)));
}

// Lists rebuilt on each register(), since the hooks above read them constantly.
let thieves: ThiefDef[] = [];
let actions: ActionDef[] = [];
let fixtures = new Map<string, FixtureDef>();

export function allMechanics(): readonly Mechanic[] {
  return mechanics;
}

export function allThieves(): readonly ThiefDef[] {
  return thieves;
}

export function thiefDef(kind: ThiefKind): ThiefDef {
  const t = allThieves().find((d) => d.kind === kind);
  if (!t) throw new Error(`unknown thief ${kind}`);
  return t;
}

export function thiefByLetter(letter: string): ThiefDef | undefined {
  return allThieves().find((d) => d.letter === letter);
}

export function allActions(): readonly ActionDef[] {
  return actions;
}

export function actionDef(kind: string): ActionDef | undefined {
  return allActions().find((a) => a.kind === kind);
}

/** AP this action costs in this state. */
export function actionCost(def: ActionDef, state: State, action: Action): number {
  return def.costOf?.(state, action) ?? def.cost;
}

export function fixtureDef(kind: FixtureKind): FixtureDef {
  const f = fixtures.get(kind);
  if (!f) throw new Error(`unknown fixture ${kind}`);
  return f;
}

/** What the player calls this fixture, such as "electronic door", for the interface. */
export function fixtureName(f: Fixture): string {
  return fixtureDef(f.kind).name(f);
}

export function allFixtureDefs(): FixtureDef[] {
  return [...fixtures.values()];
}
