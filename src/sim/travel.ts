// Travel orders (SPEC.md 3.2): a thief keeps walking toward a distant tile
// over as many turns as it takes while the rest of the crew waits. Travel is
// a convenience over ordinary moves: it only picks moves and "end" and plays
// them with step(), so it reaches exactly the states the same moves made by
// hand would, and spends the night clock the same way. It returns the actions
// it played, so a replay holds them like any others.
//
// Each move follows a route planned on what the crew knows (3.10), so it
// never steers round a guard or fixture they have not seen. The route never
// steps onto a tile the crew can see is watched and never opens a door: it
// never enters a tile whose fixture blocks sight, which for a tile anyone can
// enter is a closed door. Travel stops for everyone the moment anything new
// appears: a guard comes into view, a footstep ripple shows, a fixture or room
// is revealed, a move runs into something unseen, a noise is heard, a thief
// is seen, or any thief arrives.

import { add, DIRS, same } from './grid.ts';
import { step } from './step.ts';
import type { Action, Dir, Point, SimEvent, State, ThiefKind } from './types.ts';
import { knownState, playerView, visibleWatched } from './view.ts';
import { canEnter, crewMember, fixtureBlocksSight, inBounds, moveRange, tileIndex, tileTaken } from './world.ts';

export interface TravelOrder {
  thief: ThiefKind;
  to: Point;
}

/** Why travel stopped. */
export type TravelStop = 'arrived' | 'guard' | 'footsteps' | 'revealed' | 'noise' | 'seen' | 'blocked' | 'over';

export interface TravelResult {
  /** The actions played, in order: moves and "end". */
  actions: Action[];
  /** The state after each action. */
  states: State[];
  /** The events of each action. */
  events: SimEvent[][];
  stop: TravelStop;
}

/**
 * Shortest route from the thief to `to` that avoids watched tiles the crew
 * can see and closed doors, or null. Thieves may pass each other on the way.
 * It judges whatever state it is given: travel passes the crew's knowledge.
 */
export function travelRoute(state: State, kind: ThiefKind, to: Point): Dir[] | null {
  const thief = crewMember(state, kind);
  if (!thief) return null;
  const { map } = state;
  const mover = { type: 'thief', kind } as const;
  const watched = new Set(visibleWatched(state).map((p) => tileIndex(map, p)));
  const blocked = (p: Point) => !canEnter(state, p, mover) || watched.has(tileIndex(map, p)) || fixtureBlocksSight(state, p);
  const prev = new Map<number, { from: number; dir: Dir }>();
  const start = tileIndex(map, thief.pos);
  const seen = new Set([start]);
  let frontier = [thief.pos];
  while (frontier.length > 0) {
    const next: Point[] = [];
    for (const p of frontier) {
      if (same(p, to)) {
        const path: Dir[] = [];
        for (let i = tileIndex(map, p); i !== start; ) {
          const s = prev.get(i)!;
          path.push(s.dir);
          i = s.from;
        }
        return path.reverse();
      }
      for (const d of DIRS) {
        const q = add(p, d);
        const qi = tileIndex(map, q);
        if (!inBounds(map, q) || seen.has(qi) || blocked(q)) continue;
        seen.add(qi);
        prev.set(qi, { from: tileIndex(map, p), dir: d });
        next.push(q);
      }
    }
    frontier = next;
  }
  return null;
}

/** What the crew knows, to tell when something new appears. */
function knowledge(state: State) {
  const v = playerView(state);
  return { guards: new Set(v.guards.map((g) => g.id)), fixtures: v.fixtures.length, rooms: v.surveyed.length, footsteps: v.footsteps.length };
}

/** Play travel orders until one arrives, something new appears, or the heist ends. Thieves without an order wait. */
export function travel(start: State, orders: TravelOrder[]): TravelResult {
  const result: TravelResult = { actions: [], states: [], events: [], stop: 'over' };
  let state = start;
  const play = (action: Action): TravelStop | null => {
    const before = knowledge(state);
    const r = step(state, action);
    state = r.state;
    result.actions.push(action);
    result.states.push(state);
    result.events.push(r.events);
    if (state.status !== 'playing') return 'over';
    if (r.events.some((e) => e.type === 'noise')) return 'noise';
    if (r.events.some((e) => e.type === 'seen' || e.type === 'alarm')) return 'seen';
    if (r.events.some((e) => e.type === 'moveBlocked')) return 'blocked';
    const after = knowledge(state);
    if ([...after.guards].some((g) => !before.guards.has(g))) return 'guard';
    if (after.footsteps > 0 && action.kind === 'end') return 'footsteps';
    if (after.fixtures > before.fixtures || after.rooms > before.rooms) return 'revealed';
    return null;
  };
  for (;;) {
    for (const order of orders) {
      for (;;) {
        const thief = crewMember(state, order.thief);
        if (!thief) return { ...result, stop: 'over' };
        if (same(thief.pos, order.to)) return { ...result, stop: 'arrived' };
        if (thief.ap < 1) break;
        const route = travelRoute(knownState(state), thief.kind, order.to);
        if (!route) return { ...result, stop: 'blocked' };
        // As far as the move range goes, stopping short of another thief outside the van.
        let path = route.slice(0, moveRange(state, thief));
        const endAt = (n: number) => path.slice(0, n).reduce((p, d) => add(p, d), thief.pos);
        while (path.length > 0 && tileTaken(state, endAt(path.length), thief.kind)) {
          path = path.slice(0, -1);
        }
        if (path.length === 0) return { ...result, stop: 'blocked' };
        const stop = play({ kind: 'move', thief: thief.kind, path });
        if (stop) return { ...result, stop };
        if (same(crewMember(state, thief.kind)!.pos, order.to)) return { ...result, stop: 'arrived' };
      }
    }
    const stop = play({ kind: 'end' });
    if (stop) return { ...result, stop };
  }
}
