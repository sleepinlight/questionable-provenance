// The one entry point: step(state, action) returns the new state and the
// events that happened, in order. The input state is never changed.

import { raiseAlarm } from './alarm.ts';
import { add, chebyshev, manhattan, same } from './grid.ts';
import './mechanics/index.ts';
import { actionDef, allActions, allMechanics, thiefDef, type Ctx, type Mover, type Noise, type Watch } from './registry.ts';
import { nextRandom } from './rng.ts';
import { footsteps, observe } from './sight.ts';
import { AP_PER_TURN, CLOSE_LOOK } from './tuning.ts';
import type { Action, Guard, Point, SimEvent, State, StepResult, Thief } from './types.ts';
import { allWatches, canEnter, crewMember, pathWhere, sees, terrainAt, tileIndex } from './world.ts';

/** Why this action is illegal now, or null if step() will accept it. */
export function check(state: State, action: Action): string | null {
  if (state.status !== 'playing') return 'the heist is over';
  if (action.kind === 'end') return null;
  const def = actionDef(action.kind);
  if (!def) return `unknown action ${action.kind}`;
  if (action.thief === undefined) return 'no thief named';
  const thief = crewMember(state, action.thief);
  if (!thief) return `${action.thief} is not in the crew`;
  if (def.thieves && !def.thieves.includes(thief.kind)) return `${thiefDef(thief.kind).name} cannot ${def.kind}`;
  if (thief.ap < def.cost) return `${def.kind} needs ${def.cost} AP, ${thief.ap} left`;
  if (def.skill && state.target.holder === thief.kind) return 'a thief carrying loot cannot use skills';
  return def.check(state, action, thief);
}

/** Apply one action. Throws on an illegal action; call check() first to ask. */
export function step(state: State, action: Action): StepResult {
  const why = check(state, action);
  if (why) throw new Error(`illegal ${action.kind}: ${why}`);
  const events: SimEvent[] = [];
  const next = clone(state);
  const ctx = makeCtx(next, events, null);
  if (action.kind === 'end') {
    endTurn(ctx);
  } else {
    const def = actionDef(action.kind)!;
    const thief = crewMember(next, action.thief!)!;
    thief.ap -= def.cost;
    def.apply(ctx, action, thief);
    ctx.sweep();
  }
  return { state: next, events };
}

/** Every action step() accepts now, ending the turn last. For bots and the fuzz. */
export function legalActions(state: State): Action[] {
  if (state.status !== 'playing') return [];
  const out: Action[] = [];
  for (const thief of state.crew) {
    for (const def of allActions()) {
      if (def.thieves && !def.thieves.includes(thief.kind)) continue;
      for (const a of def.options(state, thief)) if (check(state, a) === null) out.push(a);
    }
  }
  out.push({ kind: 'end' });
  return out;
}

/** What one watcher does during the next security phase. */
export interface WatcherForecast {
  by: string;
  /** Tiles it walks, start excluded, in order. */
  path: Point[];
  /** Every tile it watches at any point during the phase. */
  tiles: Point[];
}

/**
 * What the next security phase will do if the player ends the turn now (the
 * next-turn toggle, 3.3), from the full truth. It runs the phase on a copy
 * that records what is watched instead of checking thieves, so nobody is
 * seen or arrested. The crew stays on the board: a door a thief holds open
 * stays open, and guards stop where a thief stands in the way, as they would.
 * view.ts narrows it to what the crew can see.
 */
export function forecast(state: State): WatcherForecast[] {
  const copy = { ...clone(state), status: 'playing' as const };
  const events: SimEvent[] = [];
  const watched = new Map<string, Map<number, Point>>();
  const ctx = makeCtx(copy, events, watched);
  ctx.sweep();
  for (const m of allMechanics()) m.securityPhase?.(ctx);
  const paths = new Map<string, Point[]>();
  for (const e of events) {
    if (e.type === 'guardMoved') paths.set(e.guard, [...(paths.get(e.guard) ?? []), ...e.path]);
  }
  return [...watched].map(([by, tiles]) => ({ by, path: paths.get(by) ?? [], tiles: [...tiles.values()] }));
}

/** State is plain data, so a JSON round trip copies it, and faster than structuredClone. */
function clone(state: State): State {
  const { map, ...rest } = state;
  return { map, ...(JSON.parse(JSON.stringify(rest)) as Omit<State, 'map'>) };
}

function endTurn(ctx: Ctx): void {
  const { state } = ctx;
  ctx.emit({ type: 'turnEnded', turn: state.turn });
  // Footsteps fade, and peeks close, at the end of the player phase (3.10).
  state.footsteps = [];
  state.peeks = [];
  const before = new Map(state.guards.map((g) => [g.id, { ...g.pos }]));
  // An alarm that starts during this security phase counts from the next turn.
  const alarmed = state.alarm !== null;
  for (const m of allMechanics()) {
    if (ctx.over()) return;
    m.securityPhase?.(ctx);
  }
  if (ctx.over()) return;
  state.footsteps = footsteps(state, before);
  if (alarmed) {
    state.alarm!.police -= 1;
    if (state.alarm!.police <= 0) {
      policeArrive(ctx);
      return;
    }
  } else {
    state.clock -= 1;
    pullTriggers(state, ctx.emit, allWatches(state));
  }
  state.turn += 1;
  for (const t of state.crew) t.ap = AP_PER_TURN;
  ctx.emit({ type: 'turnStarted', turn: state.turn });
}

/** The police arrest every thief not in the van, and the heist is lost (3.6, 3.7). */
function policeArrive(ctx: Ctx): void {
  const { state } = ctx;
  ctx.emit({ type: 'police', turn: state.turn });
  for (const t of [...state.crew]) {
    if (terrainAt(state.map, t.pos) === 'van') continue;
    state.crew.splice(state.crew.indexOf(t), 1);
    state.arrested.push(t.kind);
    ctx.emit({ type: 'arrested', thief: t.kind, by: 'police', at: { ...t.pos } });
  }
  state.status = 'lost';
  ctx.emit({ type: 'lost', reason: 'police' });
}

/** The guard who is up and nearest to p on foot, or null. Ties go to the first in state order. */
function nearestGuard(state: State, p: Point): Guard | null {
  let best: Guard | null = null;
  let bestLen = Infinity;
  for (const g of state.guards) {
    if (g.subdued) continue;
    const path = pathWhere(state, { type: 'guard', id: g.id }, g.pos, (q) => manhattan(q, p) <= 1);
    const len = path ? path.length : Infinity;
    if (len < bestLen) {
      best = g;
      bestLen = len;
    }
  }
  return best;
}

/**
 * Ask every mechanic's alarmTrigger whether the alarm starts now; the first
 * trigger starts it. Sightings (close look, second sighting, camera) start it
 * from sighting() below, through the same raiseAlarm, because they depend on
 * a thief coming into view rather than on the state alone.
 */
function pullTriggers(state: State, emit: (e: SimEvent) => void, watches: Watch[]): void {
  if (state.alarm) return;
  for (const m of allMechanics()) {
    const t = m.alarmTrigger?.(state, watches);
    if (t) {
      raiseAlarm(state, emit, t.cause, t.by, t.at, t.chase ?? null);
      return;
    }
  }
}

/** Send a guard to look where a thief was glimpsed, spending its one benefit of the doubt. */
function suspect(g: Guard, at: Point, emit: (e: SimEvent) => void): void {
  g.doubted = true;
  g.mode = 'investigate';
  g.investigate = { ...at };
  emit({ type: 'guardAlerted', guard: g.id, toward: { ...at } });
}

/**
 * One watcher sees one thief (3.3, 3.6). fresh is true when the thief has
 * just come into its view; otherwise this is the same sighting going on.
 */
function sighting(state: State, emit: (e: SimEvent) => void, by: string, thief: Thief, fresh: boolean): void {
  const at = { ...thief.pos };
  if (fresh) emit({ type: 'seen', thief: thief.kind, by, at });
  if (state.alarm) {
    // Every hunting guard heads for the latest sighting.
    for (const g of state.guards) if (g.mode === 'hunt' && !g.subdued) g.investigate = { ...at };
    return;
  }
  const guard = state.guards.find((g) => g.id === by && !g.subdued);
  if (guard) {
    if (chebyshev(guard.pos, thief.pos) <= CLOSE_LOOK) raiseAlarm(state, emit, 'close look', by, at);
    else if (!fresh) return;
    else if (guard.doubted) raiseAlarm(state, emit, 'second sighting', by, at);
    else {
      emit({ type: 'glimpsed', thief: thief.kind, by, at });
      suspect(guard, at, emit);
    }
    return;
  }
  // A camera cannot walk over: it sends the nearest guard, using up that guard's glimpse.
  if (!fresh) return;
  const sent = nearestGuard(state, at);
  if (!sent) return;
  if (sent.doubted) raiseAlarm(state, emit, 'camera', by, at);
  else suspect(sent, at, emit);
}

/**
 * Build the context hooks use. With record set, the context is a forecast:
 * instead of checking thieves it records every watched tile.
 */
function makeCtx(state: State, events: SimEvent[], record: Map<string, Map<number, Point>> | null): Ctx {
  // While a walk runs, events wait here and follow its moved or guardMoved event.
  let buffer: SimEvent[] | null = null;
  const emit = (e: SimEvent): void => {
    (buffer ?? events).push(e);
  };

  /** Check everything watched now: evidence, then every thief in view (3.3, 3.5). */
  const look = (): void => {
    const watches = allWatches(state);
    if (record) {
      for (const w of watches) {
        const tiles = record.get(w.by) ?? new Map<number, Point>();
        for (const p of w.tiles) tiles.set(tileIndex(state.map, p), { ...p });
        record.set(w.by, tiles);
      }
      return;
    }
    observe(state);
    pullTriggers(state, emit, watches);
    const now: State['inView'] = [];
    for (const w of watches) {
      for (const thief of state.crew) {
        if (!sees(state, w.by, thief, watches)) continue;
        now.push({ by: w.by, thief: thief.kind });
        const fresh = !state.inView.some((v) => v.by === w.by && v.thief === thief.kind);
        sighting(state, emit, w.by, thief, fresh);
      }
    }
    state.inView = now;
  };

  const over = (): boolean => state.status !== 'playing';

  const posOf = (mover: Mover): { pos: Point } => {
    const m =
      mover.type === 'thief'
        ? state.crew.find((t) => t.kind === mover.kind)
        : state.guards.find((g) => g.id === mover.id);
    if (!m) throw new Error(`no ${mover.type} ${mover.type === 'thief' ? mover.kind : mover.id}`);
    return m;
  };

  const ctx: Ctx = {
    state,
    emit,
    over,
    random() {
      const r = nextRandom(state.rng);
      state.rng = r.rng;
      return r.value;
    },
    noise(noise: Noise) {
      const event: SimEvent = { type: 'noise', at: { ...noise.at }, radius: noise.radius, cause: noise.cause, guards: [] };
      emit(event);
      for (const m of allMechanics()) event.guards.push(...(m.onNoise?.(ctx, noise) ?? []));
    },
    sweep() {
      if (!over()) look();
    },
    arrest(kind, by) {
      const thief = state.crew.find((t) => t.kind === kind);
      if (!thief || over() || record) return;
      state.crew.splice(state.crew.indexOf(thief), 1);
      state.arrested.push(kind);
      emit({ type: 'arrested', thief: kind, by, at: { ...thief.pos } });
      if (state.target.holder === kind || state.crew.length === 0) {
        state.status = 'lost';
        emit({ type: 'lost', reason: 'arrested' });
      }
    },
    walk(mover, path, onStep) {
      const body = posOf(mover);
      const from = { ...body.pos };
      const walked: Point[] = [];
      const outer = buffer;
      buffer = [];
      for (const d of path) {
        if (over()) break;
        const prev = body.pos;
        const to = add(prev, d);
        if (!canEnter(state, to, mover)) break;
        body.pos = to;
        if (mover.type === 'guard') state.guards.find((g) => g.id === mover.id)!.facing = d;
        walked.push(to);
        onStep?.(prev);
        if (over()) break;
        if (mover.type === 'thief' && state.target.holder === mover.kind && terrainAt(state.map, to) === 'van') {
          state.status = 'won';
          emit({ type: 'won', thief: mover.kind });
          break;
        }
        look();
      }
      const after = buffer;
      buffer = outer;
      if (walked.length > 0) {
        if (mover.type === 'thief') emit({ type: 'moved', thief: mover.kind, from, path: walked });
        else {
          const g = state.guards.find((x) => x.id === mover.id)!;
          emit({ type: 'guardMoved', guard: mover.id, from, path: walked, facing: g.facing });
        }
      }
      for (const e of after) emit(e);
      return walked;
    },
  };
  return ctx;
}

