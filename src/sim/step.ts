// The one entry point: step(state, action) returns the new state and the
// events that happened, in order. The input state is never changed.

import { policeHere, raiseAlarm } from './alarm.ts';
import { add } from './grid.ts';
import './mechanics/index.ts';
import { actionCost, actionDef, allActions, allMechanics, thiefDef, wireTrips, type Challenge, type Ctx, type Mover, type Noise, type Watch } from './registry.ts';
import { nextRandom } from './rng.ts';
import { footsteps, observe, unseenGuards } from './sight.ts';
import { AP_PER_TURN } from './tuning.ts';
import type { Action, Dir, Point, SimEvent, State, StepResult, ThiefKind } from './types.ts';
import { allWatches, canEnter, crewMember, inVan, runToVan, sees, tileIndex } from './world.ts';
import { knownAt, playerView } from './view.ts';

/** Why this action is illegal now, or null if step() will accept it. */
export function check(state: State, action: Action): string | null {
  if (heistOver(state)) return 'the heist is over';
  const getaway = state.status === 'getaway';
  if (action.kind === 'end') return getaway ? 'the police are here: run for the van' : null;
  const def = actionDef(action.kind);
  if (!def) return `unknown action ${action.kind}`;
  if (!!def.getaway !== getaway) return getaway ? 'the police are here: run for the van' : 'only when the police arrive';
  if (action.thief === undefined) return 'no thief named';
  const thief = crewMember(state, action.thief);
  if (!thief) return `${action.thief} is not in the crew`;
  if (def.thieves && !def.thieves.includes(thief.kind)) return `${thiefDef(thief.kind).name} cannot ${def.kind}`;
  const cost = actionCost(def, state, action);
  if (thief.ap < cost) return `${def.kind} needs ${cost} AP, ${thief.ap} left`;
  if (def.skill && state.target.holder === thief.kind) return 'a thief carrying loot cannot use skills';
  const why = def.check(state, action, thief);
  if (why || action.fumbles === undefined) return why;
  if (!Number.isInteger(action.fumbles) || action.fumbles < 1) return 'fumbles must be a whole number above 0';
  const c = def.challenge?.(state, action, thief);
  if (!c) return `${def.kind} has no mini-game to fumble here`;
  if (c.once && action.fumbles > 1) return `${def.kind} has one try: one fumble at most`;
  return null;
}

/**
 * The mini-game a legal action opens now (3.11), or null. It reads the full
 * state, so it is for the rules, bots and tools only; screens and the info
 * card read the challenge on each of ActionChoice.actions, which covers only what the crew knows.
 */
export function challengeFor(state: State, action: Action): Challenge | null {
  if (action.kind === 'end' || action.thief === undefined) return null;
  const def = actionDef(action.kind);
  const thief = crewMember(state, action.thief);
  return def && thief ? (def.challenge?.(state, action, thief) ?? null) : null;
}

export interface StepOptions {
  /**
   * False skips recording where guards were last seen (observe, 3.10),
   * which only the player's view and travel orders read. Rooms seen into and
   * fixtures known are still recorded, because rules read them: a move is
   * judged on the fixtures the crew knows and the guards in rooms it has
   * scoped out (#158, #183). For bots that play from the full truth and show
   * no one their state or events; screens never pass it. Default true.
   */
  crewSight?: boolean;
}

/** Apply one action. Throws on an illegal action; call check() first to ask. */
export function step(state: State, action: Action, options: StepOptions = {}): StepResult {
  const why = check(state, action);
  if (why) throw new Error(`illegal ${action.kind}: ${why}`);
  const events: SimEvent[] = [];
  const next = clone(state);
  const ctx = makeCtx(next, events, null, options.crewSight ?? true);
  if (action.kind === 'end') {
    endTurn(ctx);
  } else {
    const def = actionDef(action.kind)!;
    const thief = crewMember(next, action.thief!)!;
    // A wired fixture fumbled past what it forgives is tripped (3.11); the
    // wiring mechanic's alarmTrigger starts the alarm in the sweep below.
    // Fumbles never change the AP spent.
    const c = action.fumbles ? challengeFor(next, action) : null;
    thief.ap -= actionCost(def, state, action);
    // During the getaway each listed thief acts once: their run (3.6).
    if (next.status === 'getaway') next.runners = next.runners!.filter((k) => k !== thief.kind);
    def.apply(ctx, action, thief);
    if (c && wireTrips(c, action.fumbles!)) {
      const f = next.fixtures.find((x) => x.id === c.fixture);
      if (f) {
        f.tripped = true;
        // Named from what the crew knows, as moveBlocked names its blocker.
        ctx.emit({ type: 'wireTripped', thief: thief.kind, fixture: f.id, at: { ...f.pos }, what: knownAt(playerView(next), f.pos) });
      }
    }
    if (next.status === 'getaway') endRun(ctx);
    else ctx.sweep();
  }
  return { state: next, events };
}

/** True once the heist is won or lost. The getaway is not over: its runs are still to come. */
export function heistOver(state: Pick<State, 'status'>): boolean {
  return state.status === 'won' || state.status === 'lost';
}

/** Every action step() accepts now, ending the turn last. For bots and the fuzz. */
export function legalActions(state: State): Action[] {
  if (heistOver(state)) return [];
  const out: Action[] = [];
  for (const thief of state.crew) {
    for (const def of allActions()) {
      if (def.thieves && !def.thieves.includes(thief.kind)) continue;
      for (const a of def.options(state, thief)) if (check(state, a) === null) out.push(a);
    }
  }
  if (state.status === 'playing') out.push({ kind: 'end' });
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
    if (e.type !== 'guardMoved' && e.type !== 'npcMoved') continue;
    const by = e.type === 'guardMoved' ? e.guard : e.npc;
    paths.set(by, [...(paths.get(by) ?? []), ...e.path]);
  }
  // Night staff watch nothing yet, so they appear only by the paths they walk.
  const ids = new Set([...watched.keys(), ...paths.keys()]);
  return [...ids].map((by) => ({ by, path: paths.get(by) ?? [], tiles: [...(watched.get(by)?.values() ?? [])] }));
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
  const before = new Map([...state.guards, ...state.npcs].map((g) => [g.id, { ...g.pos }]));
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
    if (policeHere(state.alarm)) {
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

/**
 * The police arrive (3.6). They arrest every thief not in the van and the
 * heist is lost (3.7), unless the chase is on and the holder of the target
 * is close enough to run for the van. Then they arrest only those too far to
 * run, and the rest run in the getaway, the holder last, so the heist is not
 * decided before the others have run.
 */
function policeArrive(ctx: Ctx): void {
  const { state } = ctx;
  ctx.emit({ type: 'police', turn: state.turn });
  const holder = state.crew.find((t) => t.kind === state.target.holder);
  if (holder && getawayStarts(state)) {
    const runners: ThiefKind[] = [];
    for (const t of [...state.crew]) {
      if (inVan(state, t.pos) || t === holder) continue;
      if (runToVan(state, t)) runners.push(t.kind);
      else ctx.arrest(t.kind, 'police');
    }
    state.runners = [...runners, holder.kind];
    state.status = 'getaway';
    ctx.emit({ type: 'getaway', runners: [...state.runners] });
    return;
  }
  for (const t of [...state.crew]) {
    if (inVan(state, t.pos)) continue;
    state.crew.splice(state.crew.indexOf(t), 1);
    state.arrested.push(t.kind);
    ctx.emit({ type: 'arrested', thief: t.kind, by: 'police', at: { ...t.pos } });
  }
  state.status = 'lost';
  ctx.emit({ type: 'lost', reason: 'police' });
}

/**
 * True if the police arriving now would start the getaway (3.6): the chase is
 * on and the thief holding the target is close enough to run for the van.
 */
export function getawayStarts(state: State): boolean {
  const holder = state.crew.find((t) => t.kind === state.target.holder);
  return !!state.chase && !!holder && !!runToVan(state, holder);
}

/**
 * After a run in the getaway (3.6, 3.7). The holder of the target runs last:
 * reaching the van wins the heist, and the arrest that a stumble brings loses it.
 */
function endRun(ctx: Ctx): void {
  const { state } = ctx;
  const holder = state.crew.find((t) => t.kind === state.target.holder);
  if (!ctx.over() && holder && inVan(state, holder.pos)) {
    state.status = 'won';
    ctx.emit({ type: 'won', thief: holder.kind });
  }
  if (ctx.over()) delete state.runners;
}

/**
 * Ask every mechanic's alarmTrigger whether the alarm starts now; the first
 * trigger starts it. Sightings (close look, second sighting, camera) start it
 * from onSighting hooks (mechanics/sightings.ts), through the same raiseAlarm,
 * because they depend on a thief coming into view rather than on the state alone.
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

/**
 * Build the context hooks use. With record set, the context is a forecast:
 * instead of checking thieves it records every watched tile.
 */
function makeCtx(state: State, events: SimEvent[], record: Map<string, Map<number, Point>> | null, crewSight = true): Ctx {
  // While a walk runs, events wait here and follow its moved or guardMoved event.
  let buffer: SimEvent[] | null = null;
  const emit = (e: SimEvent): void => {
    (buffer ?? events).push(e);
  };
  // Guards the crew could not see at the last look, or when the action began (3.3 surprise).
  let unseen = record ? new Set<string>() : unseenGuards(state);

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
    observe(state, crewSight);
    pullTriggers(state, emit, watches);
    const now: State['inView'] = [];
    for (const w of watches) {
      for (const thief of state.crew) {
        if (!sees(state, w.by, thief, watches)) continue;
        now.push({ by: w.by, thief: thief.kind });
        const fresh = !state.inView.some((v) => v.by === w.by && v.thief === thief.kind);
        if (fresh) emit({ type: 'seen', thief: thief.kind, by: w.by, at: { ...thief.pos } });
        for (const m of allMechanics()) m.onSighting?.(ctx, { by: w.by, thief, fresh, surprise: unseen.has(w.by) });
      }
    }
    state.inView = now;
    unseen = unseenGuards(state);
  };

  const isOver = (): boolean => heistOver(state);

  const bodyOf = (mover: Mover): { pos: Point; facing?: Dir } => {
    const m =
      mover.type === 'thief'
        ? state.crew.find((t) => t.kind === mover.kind)
        : (mover.type === 'guard' ? state.guards : state.npcs).find((g) => g.id === mover.id);
    if (!m) throw new Error(`no ${mover.type} ${mover.type === 'thief' ? mover.kind : mover.id}`);
    return m;
  };

  const ctx: Ctx = {
    state,
    emit,
    over: isOver,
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
      if (!isOver()) look();
    },
    arrest(kind, by) {
      const thief = state.crew.find((t) => t.kind === kind);
      if (!thief || isOver() || record) return;
      state.crew.splice(state.crew.indexOf(thief), 1);
      state.arrested.push(kind);
      emit({ type: 'arrested', thief: kind, by, at: { ...thief.pos } });
      if (state.target.holder === kind || state.crew.length === 0) {
        state.status = 'lost';
        emit({ type: 'lost', reason: 'arrested' });
      }
    },
    walk(mover, path, onStep) {
      const body = bodyOf(mover);
      const from = { ...body.pos };
      const walked: Point[] = [];
      const outer = buffer;
      buffer = [];
      for (const d of path) {
        if (isOver()) break;
        const prev = body.pos;
        const to = add(prev, d);
        if (!canEnter(state, to, mover)) break;
        body.pos = to;
        if (mover.type !== 'thief') body.facing = d;
        walked.push(to);
        onStep?.(prev);
        if (isOver()) break;
        if (mover.type === 'thief' && state.target.holder === mover.kind && inVan(state, to)) {
          state.status = 'won';
          emit({ type: 'won', thief: mover.kind });
          break;
        }
        for (const m of allMechanics()) {
          if (isOver()) break;
          m.onEnter?.(ctx, mover, to);
        }
        if (isOver()) break;
        look();
      }
      const after = buffer;
      buffer = outer;
      if (walked.length > 0) {
        if (mover.type === 'thief') emit({ type: 'moved', thief: mover.kind, from, path: walked });
        else if (mover.type === 'guard') emit({ type: 'guardMoved', guard: mover.id, from, path: walked, facing: body.facing! });
        else emit({ type: 'npcMoved', npc: mover.id, from, path: walked, facing: body.facing! });
      }
      for (const e of after) emit(e);
      return walked;
    },
  };
  return ctx;
}

