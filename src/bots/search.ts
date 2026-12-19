// The search bot (SPEC.md 6.2 step 6 and section 10): tries to win a museum
// with a given crew. A beam search over whole turns: each turn it keeps the
// best few states, and from each one a smaller beam over single actions
// (moves and skills) builds candidate turns that end with "end". States are
// scored by distance to the target, distance from there to the van,
// exposure to tiles guards will watch next turn, and the alarm and arrests,
// so it looks for a ghost win first but can still win with the alarm
// running. Lost states are dropped.
//
// It plays from the full truth (SPEC.md 3.10 lets bots use either view), so
// it skips actions that change nothing the rules read, such as peeking.
// The weights below are the bot's own, not rules, so they live here and not
// in tuning.ts.

import { DIRS, add, allWatches, cleanWorks, concealedFrom, targetSealed, forecast, inBounds, legalActions, passable, same, step, terrainAt, thiefDef, walk } from '../sim/index.ts';
import type { Action, Point, State, Thief, ThiefKind } from '../sim/index.ts';

/** Extra distance a locked door costs, roughly a turn spent picking or forcing it. */
const LOCKED_DOOR_COST = 4;
/** Actions left before the target is out: open the case, take it. */
const CASE_COST = 1;
const TAKE_COST = 1;
/** Score lost for each thief standing on a tile watched during the next security phase. */
const EXPOSED_COST = 20;
/** Score lost once the alarm runs: worth about this many tiles of walking. */
const ALARM_COST = 60;
/** Score lost per guard off its patrol: investigating, looking round or hunting. */
const ALERT_COST = 15;
/** Score lost per arrested thief. */
const ARREST_COST = 40;
/** Extra distance for a thief who can open the target's case only loudly, so a quiet opener goes first when the crew has one. */
const LOUD_OPEN_COST = 4;
/** Weight of each guard handler's distance to the target, so they close in behind whoever opens it. */
const FOLLOW_WEIGHT = 0.25;
/** A follower's distance beyond this counts as this, so one walled off by a locked door is not pulled at all. */
const FAR = 40;
/** Extra distance a tile with night staff on it costs: they walk on, but not soon (#156). */
const STAFF_COST = 12;
/** Score lost for each night staff member the crew stops in their tracks next security phase (#156). */
const BLOCKING_COST = 20;


export interface SearchOptions {
  /** States kept per turn. */
  beam?: number;
  /** Partial states kept per action within a turn. */
  turnBeam?: number;
  /** Moves tried per thief per action: this many toward the goal and this many toward the van. */
  moves?: number;
  /** Give up after this turn. */
  maxTurns?: number;
  /** Action kinds the bot may not play, such as ["smash"], to look for other routes. */
  exclude?: readonly string[];
}

export interface SearchResult {
  won: boolean;
  actions: Action[];
  /** The state at the end: won, or the best state when the search gave up. What the crew knows (3.10) is not recorded on it. */
  state: State;
  /** Turns searched. */
  turns: number;
  msPerTurn: number;
  /** States step() produced. */
  steps: number;
}

interface Node {
  state: State;
  actions: Action[];
  score: number;
  /** Within a turn, thieves act in crew order: the first crew index that may still act. */
  from?: number;
}

const END: Action = { kind: 'end' };
/** The bot plays from the full truth, so its steps skip recording what the crew sees (3.10). */
const BOT_STEP = { crewSight: false };

/** What the rules read of a state, AP and the crew's knowledge left out. */
function rulesKey(s: State): string {
  return JSON.stringify([s.crew.map((t) => [t.kind, t.pos]), s.guards, s.fixtures, s.target, s.alarm, s.arrested, s.inView]);
}

/** A key for states that are the same for the rest of the heist. */
function stateKey(s: State): string {
  return JSON.stringify([s.turn, s.crew, s.guards, s.fixtures, s.target]);
}

/**
 * Distances in tiles to the nearest goal tile for a thief, through locked
 * doors at a price, through fixtures a crew member opens from elsewhere
 * (`remote`, such as an electronic door worked from a terminal) at the same
 * price, and along this thief's own hops past walls (`hops`: from each
 * landing tile back to where the hop starts), such as a vent.
 */
function distanceField(state: State, goals: Point[], openLocks: boolean, remote: ReadonlySet<string> = new Set(), hops?: ReadonlyMap<number, number[]>): Int32Array {
  const { map } = state;
  const field = new Int32Array(map.width * map.height).fill(1 << 20);
  const mover = { type: 'thief', kind: state.crew[0]!.kind } as const;
  const staff = new Set(state.npcs.map((n) => n.pos.y * map.width + n.pos.x));
  const cost = (p: Point): number | null => {
    if (passable(state, p, mover)) return staff.has(p.y * map.width + p.x) ? 1 + STAFF_COST : 1;
    if (state.fixtures.some((f) => remote.has(f.id) && same(f.pos, p))) return 1 + LOCKED_DOOR_COST;
    const lockedDoor = state.fixtures.some((f) => f.kind === 'door' && f.locked && same(f.pos, p));
    return lockedDoor && openLocks && terrainAt(map, p) === 'floor' ? 1 + LOCKED_DOOR_COST : null;
  };
  // Small integer costs: a bucket queue.
  const buckets: Point[][] = [[]];
  for (const g of goals) {
    const d = staff.has(g.y * map.width + g.x) ? STAFF_COST : 0;
    field[g.y * map.width + g.x] = d;
    (buckets[d] ??= []).push(g);
  }
  for (let d = 0; d < buckets.length; d++) {
    for (const p of buckets[d] ?? []) {
      if (field[p.y * map.width + p.x] !== d) continue;
      for (const dir of DIRS) {
        const q = add(p, dir);
        if (!inBounds(map, q)) continue;
        const c = cost(q);
        if (c === null) continue;
        const i = q.y * map.width + q.x;
        if (d + c < field[i]!) {
          field[i] = d + c;
          (buckets[d + c] ??= []).push(q);
        }
      }
      for (const i of hops?.get(p.y * map.width + p.x) ?? []) {
        if (d + 1 < field[i]!) {
          field[i] = d + 1;
          (buckets[d + 1] ??= []).push({ x: i % map.width, y: Math.floor(i / map.width) });
        }
      }
    }
  }
  return field;
}

/** True if this thief, alone beside a guard, has an action aimed at that guard. */
function handles(start: State, thief: Thief, exclude: readonly string[]): boolean {
  return start.guards.some((g) =>
    DIRS.map((d) => add(g.pos, d)).some((pos) => {
      if (!inBounds(start.map, pos) || !passable(start, pos, { type: 'thief', kind: thief.kind })) return false;
      const alone: State = { ...start, crew: [{ ...thief, pos }] };
      return legalActions(alone).some((a) => !exclude.includes(a.kind) && a.at !== undefined && same(a.at, g.pos));
    }),
  );
}

/** True if this thief, alone beside a locked door, has an action that leaves it unlocked. */
function unlocks(start: State, thief: Thief, exclude: readonly string[]): boolean {
  return start.fixtures.some((f) => {
    if (f.kind !== 'door' || !f.locked) return false;
    return DIRS.map((d) => add(f.pos, d)).some((pos) => {
      if (!inBounds(start.map, pos) || !passable(start, pos, { type: 'thief', kind: thief.kind })) return false;
      const alone: State = { ...start, crew: [{ ...thief, pos }] };
      return legalActions(alone).some((a) => {
        if (a.kind === 'move' || a.kind === 'end' || exclude.includes(a.kind)) return false;
        const door = step(alone, a).state.fixtures.find((x) => x.id === f.id);
        return door?.kind === 'door' && !door.locked;
      });
    });
  });
}

/** Distance fields to the target and to the van, cached by which doors are still locked. */
class Scorer {
  private cache = new Map<string, Int32Array>();
  private readonly openLocks: boolean;
  private readonly vans: Point[] = [];
  /** Thieves who can open the target's case themselves, by trying each one's actions beside it. */
  private readonly openers: Set<ThiefKind>;
  /** Thieves who can open a locked door themselves: only their distances pass through locked doors. */
  private readonly unlockers: Set<ThiefKind>;
  /** Openers who can do it without a noise. */
  private readonly quiet: Set<ThiefKind>;
  /** Thieves with an action of their own to use on a guard beside them, such as a chat or a subdue. */
  private readonly handlers: Set<ThiefKind>;
  /** Fixtures a crew member opens from elsewhere, such as an electronic door from a terminal: who and from where. */
  private readonly remote = new Map<string, { thief: ThiefKind; from: Point }[]>();
  /** Each thief's own hops past walls, such as a vent: from each landing tile back to where the hop starts. */
  private readonly hops = new Map<ThiefKind, Map<number, number[]>>();

  constructor(start: State, private readonly exclude: readonly string[]) {
    this.unlockers = new Set(start.crew.filter((t) => unlocks(start, t, exclude)).map((t) => t.kind));
    this.openLocks = this.unlockers.size > 0;
    const { map } = start;
    for (let i = 0; i < map.terrain.length; i++) {
      if (map.terrain[i] === 'van') this.vans.push({ x: i % map.width, y: Math.floor(i / map.width) });
    }
    this.openers = new Set(start.crew.filter((t) => this.opens(start, t, exclude, false)).map((t) => t.kind));
    this.quiet = new Set(start.crew.filter((t) => this.opens(start, t, exclude, true)).map((t) => t.kind));
    this.handlers = new Set(start.crew.filter((t) => handles(start, t, exclude)).map((t) => t.kind));
    // What the crew opens from a distance and its hops past walls, from the rules' clean answers.
    const plan: State = { ...start, guards: [], npcs: [] };
    for (const w of cleanWorks(plan)) {
      const thief = start.crew.find((t) => t.kind === w.thief);
      if (!thief || exclude.includes(w.action.kind)) continue;
      const tile = (p: Point) => p.y * map.width + p.x;
      if (!same(w.to, w.from)) {
        const back = this.hops.get(w.thief) ?? new Map<number, number[]>();
        back.set(tile(w.to), [...(back.get(tile(w.to)) ?? []), tile(w.from)]);
        this.hops.set(w.thief, back);
      }
      const f = w.fixture === null ? undefined : plan.fixtures.find((x) => x.id === w.fixture);
      // Worked from beside it, such as a picked lock: the thief walks to it, as the fields already allow.
      if (!f || Math.abs(w.from.x - f.pos.x) + Math.abs(w.from.y - f.pos.y) <= 1) continue;
      // Only what it opens: the tile stops someone in the crew before and lets them through after.
      const after = step({ ...plan, crew: [{ ...thief, pos: { ...w.from } }] }, w.action, BOT_STEP).state;
      const opens = start.crew.some((t) => !passable(plan, f.pos, { type: 'thief', kind: t.kind }) && passable(after, f.pos, { type: 'thief', kind: t.kind }));
      if (opens) this.remote.set(f.id, [...(this.remote.get(f.id) ?? []), { thief: w.thief, from: { ...w.from } }]);
    }
  }

  /** True if this thief, alone beside the target, has an action that leaves it unsealed; with `quiet`, one that makes no noise. */
  private opens(start: State, thief: Thief, exclude: readonly string[], quiet: boolean): boolean {
    const at = start.target.at;
    if (!at || !targetSealed(start)) return true;
    return this.besideTarget(start, at).some((pos) => {
      const alone: State = { ...start, crew: [{ ...thief, pos }] };
      return legalActions(alone).some((a) => {
        if (a.kind === 'move' || a.kind === 'end' || exclude.includes(a.kind)) return false;
        const r = step(alone, a);
        return !targetSealed(r.state) && !(quiet && r.events.some((e) => e.type === 'noise'));
      });
    });
  }

  /**
   * Distances to the van or beside the target, for `kind` with its own hops
   * when given. With `remote`, fixtures a crew member opens from elsewhere
   * pass at a price; without, only as they stand.
   */
  private field(state: State, to: 'van' | Point, openLocks = this.openLocks, kind?: ThiefKind, remote = true): Int32Array {
    return this.cached(state, to === 'van' ? 'van' : `${to.x},${to.y}`, () => (to === 'van' ? this.vans : this.besideTarget(state, to)), openLocks, kind, remote);
  }

  /** Distances to one tile, such as where a thief works a terminal. */
  private toward(state: State, p: Point, kind: ThiefKind): Int32Array {
    return this.cached(state, `at ${p.x},${p.y}`, () => [p], false, kind, true);
  }

  private cached(state: State, goal: string, goals: () => Point[], openLocks: boolean, kind: ThiefKind | undefined, remote: boolean): Int32Array {
    const locked = state.fixtures.filter((f) => f.kind === 'door' && f.locked).map((f) => f.id).join();
    const staff = state.npcs.map((n) => `${n.pos.x},${n.pos.y}`).join();
    const mover = { type: 'thief', kind: state.crew[0]!.kind } as const;
    const shut = [...this.remote.keys()].filter((id) => !passable(state, state.fixtures.find((f) => f.id === id)!.pos, mover)).join();
    const hops = kind && this.hops.has(kind) ? kind : '';
    const key = `${goal}|${locked}|${staff}|${openLocks}|${hops}|${remote}|${shut}`;
    let f = this.cache.get(key);
    if (!f) {
      f = distanceField(state, goals(), openLocks, remote ? new Set(this.remote.keys()) : new Set(), hops ? this.hops.get(hops) : undefined);
      this.cache.set(key, f);
    }
    return f;
  }

  /**
   * Steps the crew must spend before this thief can walk its field from
   * tile i: when the way needs something opened from elsewhere, the walk of
   * whoever opens it to where they work it, the nearest such first. Zero
   * when the way is open without.
   */
  private opening(state: State, kind: ThiefKind, i: number, to: 'van' | Point, openLocks: boolean): number {
    if (this.remote.size === 0 || this.field(state, to, openLocks, kind, false)[i]! < 1 << 20) return 0;
    return Math.min(1 << 20, ...this.workers(state).map((w) => w.steps));
  }

  /** For each fixture opened from elsewhere that is shut now, each crew member who can open it and how far they are from where they work it. */
  private workers(state: State): { thief: ThiefKind; from: Point; steps: number }[] {
    const w = state.map.width;
    const mover = { type: 'thief', kind: state.crew[0]!.kind } as const;
    const out: { thief: ThiefKind; from: Point; steps: number }[] = [];
    for (const [id, ways] of this.remote) {
      const f = state.fixtures.find((x) => x.id === id);
      if (!f || passable(state, f.pos, mover)) continue;
      for (const way of ways) {
        const t = state.crew.find((c) => c.kind === way.thief);
        if (t) out.push({ ...way, steps: this.toward(state, way.from, t.kind)[t.pos.y * w + t.pos.x]! });
      }
    }
    return out;
  }

  /** Where this thief should head to open something for the crew, as a field, or null. */
  aim(state: State, kind: ThiefKind): Int32Array | null {
    const mine = this.workers(state).filter((x) => x.thief === kind).sort((a, b) => a.steps - b.steps)[0];
    return mine ? this.toward(state, mine.from, kind) : null;
  }

  private besideTarget(state: State, at: Point): Point[] {
    const mover = { type: 'thief', kind: state.crew[0]!.kind } as const;
    return DIRS.map((d) => add(at, d)).filter((p) => inBounds(state.map, p) && passable(state, p, mover));
  }

  /** Field a thief walks down now: to the target, or to the van once anyone holds it. With `kind`, along that thief's own hops too. */
  goal(state: State, kind?: ThiefKind): Int32Array {
    return state.target.at ? this.field(state, state.target.at, this.openLocks, kind) : this.field(state, 'van', this.openLocks, kind);
  }

  van(state: State, kind?: ThiefKind): Int32Array {
    return this.field(state, 'van', this.openLocks, kind);
  }

  /** Estimated tiles and actions left to win. Lower is better. */
  remaining(state: State): number {
    const w = state.map.width;
    const toVan = this.van(state);
    const { holder, at } = state.target;
    if (holder) {
      const t = state.crew.find((c) => c.kind === holder)!;
      const i = t.pos.y * w + t.pos.x;
      return this.field(state, 'van', this.openLocks, holder)[i]! + this.opening(state, holder, i, 'van', this.openLocks);
    }
    const heavy = state.map.target.weight === 'heavy';
    const closed = targetSealed(state);
    const reachers = closed && state.crew.some((t) => this.openers.has(t.kind)) ? state.crew.filter((t) => this.openers.has(t.kind)) : state.crew;
    let best = 1 << 20;
    let lead: ThiefKind | null = null;
    const open = this.field(state, at!, false);
    for (const t of reachers) {
      if (heavy && thiefDef(t.kind).heavy === 'none') continue;
      const locks = this.unlockers.has(t.kind) && this.openLocks;
      const i = t.pos.y * w + t.pos.x;
      const d = this.field(state, at!, locks, t.kind)[i]! + this.opening(state, t.kind, i, at!, locks) + (closed && !this.quiet.has(t.kind) ? LOUD_OPEN_COST : 0);
      if (d < best) [best, lead] = [d, t.kind];
    }
    const back = lead ? this.van(state, lead) : toVan;
    const fromTarget = Math.min(...this.besideTarget(state, at!).map((p) => back[p.y * w + p.x]!));
    // Thieves who handle guards follow, more slowly: the guards that matter stand near the target, such as a post a Grifter chats round.
    // They follow only through open doors, so none waits on the tile a lock must be opened from.
    let following = 0;
    for (const t of state.crew) if (this.handlers.has(t.kind) && t.kind !== lead) following += Math.min(open[t.pos.y * w + t.pos.x]!, FAR);
    return best + (closed ? CASE_COST : 0) + TAKE_COST + fromTarget + FOLLOW_WEIGHT * following;
  }

  /** Score of a state at the start of a turn. Higher is better. */
  score(state: State): number {
    if (state.status === 'won') return Infinity;
    if (state.status === 'lost') return -Infinity;
    return -this.remaining(state) - EXPOSED_COST * this.exposed(state) - BLOCKING_COST * blocking(state, this.goal(state)) - this.trouble(state);
  }

  /**
   * Thieves standing on tiles watched during the next security phase. A hold
   * on a guard, such as a chat, lasts one phase, but the crew can renew it
   * before the phase comes: so this is the fewest exposed after any one
   * quiet action at a guard first, or after none.
   */
  private exposed(state: State): number {
    const count = (s: State): number => {
      const watches = forecast(s);
      return s.crew.filter((t) => watches.some((w) => !concealedFrom(s, t, w.by) && w.tiles.some((p) => same(p, t.pos)))).length;
    };
    let fewest = count(state);
    if (fewest === 0) return 0;
    for (const a of legalActions(state)) {
      if (a.kind === 'move' || a.kind === 'end' || !a.at || !this.handlers.has(a.thief!) || this.exclude.includes(a.kind)) continue;
      if (!state.guards.some((g) => same(g.pos, a.at!))) continue;
      const r = step(state, a);
      if (r.state.status !== 'playing' || r.events.some((e) => e.type === 'noise') || r.state.alarm) continue;
      fewest = Math.min(fewest, count(r.state));
    }
    return fewest;
  }

  /** What the alarm and arrests cost a state. */
  trouble(state: State): number {
    const alerted = state.guards.filter((g) => g.mode !== 'patrol').length;
    return (state.alarm ? ALARM_COST : 0) + ARREST_COST * state.arrested.length + ALERT_COST * alerted;
  }
}

/**
 * Night staff that a thief stops next security phase while they stand in that
 * thief's way to its goal: neither can pass, so it lasts until the thief backs
 * off. A thief that stops staff from somewhere off its own way, such as
 * holding a cleaner in a cupboard, is not counted.
 */
function blocking(state: State, goal: Int32Array): number {
  if (state.npcs.length === 0) return 0;
  const w = state.map.width;
  const free = forecast({ ...state, crew: [] });
  let n = 0;
  for (const npc of state.npcs) {
    const path = free.find((f) => f.by === npc.id)?.path ?? [];
    const thief = path.map((p) => state.crew.find((t) => same(t.pos, p))).find((t) => t !== undefined);
    if (thief && goal[npc.pos.y * w + npc.pos.x]! < goal[thief.pos.y * w + thief.pos.x]!) n += 1;
  }
  return n;
}

/**
 * Actions to try from a state mid-turn: every legal action but moves and end,
 * and per thief the few moves that cross no watched tile and end nearest the
 * goal or nearest the van.
 */
function candidates(state: State, scorer: Scorer, moves: number, from: number, exclude: readonly string[]): Action[] {
  const allowed = new Set(state.crew.slice(from).map((t) => t.kind));
  const w = state.map.width;
  const watches = allWatches(state);
  // Tiles each thief would be seen on: watchers that ignore a thief (a disguise) do not count for it.
  const watchedFor = new Map<string, Set<number>>();
  for (const t of state.crew) {
    const tiles = new Set<number>();
    for (const watch of watches) if (!concealedFrom(state, t, watch.by)) for (const p of watch.tiles) tiles.add(p.y * w + p.x);
    watchedFor.set(t.kind, tiles);
  }
  const out: Action[] = [];
  const byThief = new Map<string, { action: Action; end: number }[]>();
  for (const a of legalActions(state)) {
    if (a.kind === 'end' || !allowed.has(a.thief!) || exclude.includes(a.kind)) continue;
    if (a.kind !== 'move') {
      out.push(a);
      continue;
    }
    const tiles = walk(state.crew.find((t) => t.kind === a.thief)!.pos, a.path!);
    const watched = watchedFor.get(a.thief!)!;
    if (tiles.some((p) => watched.has(p.y * w + p.x))) continue;
    const end = tiles.at(-1)!;
    byThief.set(a.thief!, [...(byThief.get(a.thief!) ?? []), { action: a, end: end.y * w + end.x }]);
  }
  for (const [kind, list] of byThief) {
    const goal = scorer.goal(state, kind as ThiefKind);
    const van = scorer.van(state, kind as ThiefKind);
    const toGoal = [...list].sort((x, y) => goal[x.end]! - goal[y.end]!).slice(0, moves);
    const toVan = [...list].sort((x, y) => van[x.end]! - van[y.end]!).slice(0, moves);
    // A thief who opens something for the crew from elsewhere, such as the Hacker at a terminal, also heads there.
    const aim = scorer.aim(state, kind as ThiefKind);
    const toWork = aim ? [...list].sort((x, y) => aim[x.end]! - aim[y.end]!).slice(0, moves) : [];
    for (const m of new Set([...toGoal, ...toVan, ...toWork])) out.push(m.action);
  }
  return out;
}

/** Candidate whole turns from a state at the start of a turn: the states after "end", best first. */
function planTurn(start: Node, scorer: Scorer, o: Required<SearchOptions>, counter: { steps: number }): Node[] {
  const results: Node[] = [];
  const seen = new Set<string>([stateKey(start.state)]);
  let layer: Node[] = [start];
  while (layer.length > 0) {
    const next: Node[] = [];
    for (const node of layer) {
      const ended = step(node.state, END, BOT_STEP).state;
      counter.steps += 1;
      if (ended.status === 'won') return [{ state: ended, actions: [...node.actions, END], score: Infinity }];
      if (ended.status !== 'lost') results.push({ state: ended, actions: [...node.actions, END], score: -scorer.remaining(ended) - scorer.trouble(ended) - BLOCKING_COST * blocking(ended, scorer.goal(ended)) });
      for (const a of candidates(node.state, scorer, o.moves, node.from ?? 0, o.exclude)) {
        const s = step(node.state, a, BOT_STEP).state;
        counter.steps += 1;
        // An action that spends AP and changes nothing the rules read, such as a peek, which shows only what the bot already knows.
        if (s.status === 'lost' || rulesKey(s) === rulesKey(node.state)) continue;
        const actions = [...node.actions, a];
        if (s.status === 'won') return [{ state: s, actions, score: Infinity }];
        const key = stateKey(s);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ state: s, actions, score: -scorer.remaining(s) - scorer.trouble(s), from: Math.max(0, s.crew.findIndex((t) => t.kind === a.thief)) });
      }
    }
    next.sort((a, b) => b.score - a.score);
    layer = next.slice(0, o.turnBeam);
  }
  // Forecasting exposure costs a security phase, so only the best few turns get it.
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, o.beam).map((r) => ({ state: r.state, actions: r.actions, score: scorer.score(r.state) }));
}

export function searchHeist(start: State, options: SearchOptions = {}): SearchResult {
  const o: Required<SearchOptions> = { beam: 16, turnBeam: 8, moves: 3, maxTurns: 40, exclude: [], ...options };
  const scorer = new Scorer(start, o.exclude);
  const counter = { steps: 0 };
  const t0 = performance.now();
  let beam: Node[] = [{ state: start, actions: [], score: scorer.score(start) }];
  let turns = 0;
  const done = (node: Node, won: boolean): SearchResult => ({
    won,
    actions: node.actions,
    state: node.state,
    turns,
    msPerTurn: (performance.now() - t0) / Math.max(1, turns),
    steps: counter.steps,
  });
  while (start.status === 'playing' && turns < o.maxTurns) {
    turns += 1;
    const pool = new Map<string, Node>();
    for (const node of beam) {
      for (const r of planTurn(node, scorer, o, counter)) {
        if (r.state.status === 'won') return done(r, true);
        const key = stateKey(r.state);
        const have = pool.get(key);
        if (!have || have.actions.length > r.actions.length) pool.set(key, r);
      }
    }
    if (pool.size === 0) return done(beam[0]!, false);
    beam = [...pool.values()].sort((a, b) => b.score - a.score).slice(0, o.beam);
  }
  return done(beam[0]!, start.status === 'won');
}
