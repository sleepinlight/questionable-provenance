// The one entry point: step(state, action) returns the new state and the
// events that happened, in order. The input state is never changed.

import { add } from './grid.ts';
import './mechanics/index.ts';
import { actionDef, allActions, allMechanics, thiefDef, type Ctx, type Mover, type Noise } from './registry.ts';
import { nextRandom } from './rng.ts';
import { AP_PER_TURN } from './tuning.ts';
import type { Action, Point, SimEvent, State, StepResult } from './types.ts';
import { allWatches, canEnter, crewMember, terrainAt, tileIndex, watcherOf } from './world.ts';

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
 * without the crew, so routes ignore thieves who would stand in the way.
 * view.ts narrows it to what the crew can see.
 */
export function forecast(state: State): WatcherForecast[] {
  const copy = { ...clone(state), crew: [], status: 'playing' as const };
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
  for (const m of allMechanics()) {
    if (ctx.over()) return;
    m.securityPhase?.(ctx);
  }
  if (ctx.over()) return;
  state.turn += 1;
  for (const t of state.crew) t.ap = AP_PER_TURN;
  ctx.emit({ type: 'turnStarted', turn: state.turn });
}

/**
 * Build the context hooks use. With record set, the context is a forecast:
 * instead of checking thieves it records every watched tile.
 */
function makeCtx(state: State, events: SimEvent[], record: Map<string, Map<number, Point>> | null): Ctx {
  const emit = (e: SimEvent): void => {
    events.push(e);
  };

  /** The first thief seen now, as seen and lost events; or none. */
  const look = (): SimEvent[] => {
    const watches = allWatches(state);
    if (record) {
      for (const w of watches) {
        const tiles = record.get(w.by) ?? new Map<number, Point>();
        for (const p of w.tiles) tiles.set(tileIndex(state.map, p), { ...p });
        record.set(w.by, tiles);
      }
      return [];
    }
    for (const thief of state.crew) {
      const by = watcherOf(state, thief, watches);
      if (by) {
        state.status = 'lost';
        return [
          { type: 'seen', thief: thief.kind, by, at: { ...thief.pos } },
          { type: 'lost', reason: 'seen' },
        ];
      }
    }
    return [];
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
      if (over()) return;
      for (const e of look()) emit(e);
    },
    walk(mover, path, onStep) {
      const body = posOf(mover);
      const from = { ...body.pos };
      const walked: Point[] = [];
      let outcome: SimEvent[] = [];
      for (const d of path) {
        if (over()) break;
        const prev = body.pos;
        const to = add(prev, d);
        if (!canEnter(state, to, mover)) break;
        body.pos = to;
        if (mover.type === 'guard') state.guards.find((g) => g.id === mover.id)!.facing = d;
        walked.push(to);
        onStep?.(prev);
        if (
          mover.type === 'thief' &&
          state.target.holder === mover.kind &&
          terrainAt(state.map, to) === 'van'
        ) {
          state.status = 'won';
          outcome = [{ type: 'won', thief: mover.kind }];
          break;
        }
        outcome = look();
        if (outcome.length > 0) break;
      }
      if (walked.length > 0) {
        if (mover.type === 'thief') emit({ type: 'moved', thief: mover.kind, from, path: walked });
        else {
          const g = state.guards.find((x) => x.id === mover.id)!;
          emit({ type: 'guardMoved', guard: mover.id, from, path: walked, facing: g.facing });
        }
      }
      for (const e of outcome) emit(e);
      return walked;
    },
  };
  return ctx;
}

