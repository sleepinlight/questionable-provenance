// Hand-made museums 2 and 3 (SPEC.md 6.1, issue #101): the fairness rules of
// the Room features design on every hand-made and saved museum, and
// checked-in wins for museum 2 and for each saved museum (#191).

import { describe, expect, it } from 'vitest';
import { exits } from '../alarm.ts';
import { add, chebyshev, DIRS, same } from '../grid.ts';
import { decodeReplay } from '../replay.ts';
import { forecast, step } from '../step.ts';
import { ENTRY_WATCH_SHARE, VAN_CLEAR } from '../tuning.ts';
import { newState } from '../museum.ts';
import { fixtureDef, type Mover } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { allWatches, passable, terrainAt } from '../world.ts';
import { handMadeIds, handMadeMuseum, savedIds } from './index.ts';
import { MUSEUM_2_CHAT_SWAP, MUSEUM_2_FRONT, MUSEUM_2_NO_MUSCLE, MUSEUM_2_SERVICE, SAVED_WINS, WINS } from './wins.ts';

function play(text: string): State {
  const r = decodeReplay(text);
  let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
  for (const a of r.actions) s = step(s, a).state;
  return s;
}

const start = (id: string): State => newState(handMadeMuseum(id), ['muscle', 'safecracker', 'forger'], id);

/** Tiles a mover reaches from `from`, through every door, locked or not. */
function reach(s: State, mover: Mover, from: Point): Set<string> {
  const key = (p: Point) => `${p.x},${p.y}`;
  const door = (p: Point) => s.fixtures.some((f) => same(f.pos, p) && fixtureDef(f.kind).peekable);
  const seen = new Set([key(from)]);
  const queue = [from];
  for (let p = queue.shift(); p; p = queue.shift()) {
    for (const d of DIRS) {
      const q = add(p, d);
      if (seen.has(key(q)) || !(passable(s, q, mover) || door(q))) continue;
      seen.add(key(q));
      queue.push(q);
    }
  }
  return seen;
}

const everyId = [...handMadeIds, ...savedIds];

describe('every hand-made and saved museum keeps the Room features fairness rules', () => {
  it.each(everyId)('%s has no room feature next to a door', (id) => {
    const s = start(id);
    const doors = s.fixtures.filter((f) => fixtureDef(f.kind).peekable);
    const crowding = s.fixtures.filter((f) => fixtureDef(f.kind).terrain && doors.some((d) => DIRS.some((dir) => same(add(d.pos, dir), f.pos))));
    expect(crowding.map((f) => f.id)).toEqual([]);
  });

  it.each(everyId)('%s lets thieves and guards reach every floor tile', (id) => {
    const s = start(id);
    const street = s.crew[0]!.pos;
    const thief: Mover = { type: 'thief', kind: 'muscle' };
    // Guards never step on the van, so they start from the street beside it.
    const kerb = DIRS.map((d) => add(street, d)).find((p) => terrainAt(s.map, p) === 'street')!;
    const guard: Mover = { type: 'guard', id: s.guards[0]!.id };
    const byThief = reach(s, thief, street);
    const byGuard = reach(s, guard, kerb);
    const floor: string[] = [];
    for (let y = 0; y < s.map.height; y++) {
      for (let x = 0; x < s.map.width; x++) {
        const p = { x, y };
        if (terrainAt(s.map, p) === 'floor' && passable(s, p, thief)) floor.push(`${x},${y}`);
      }
    }
    expect(floor.filter((k) => !byThief.has(k) || !byGuard.has(k))).toEqual([]);
  });
});

describe('every hand-made and saved museum keeps its guards clear of the van and the doors to the outside (#224)', () => {
  /**
   * Each turn until the night clock runs out, with the crew in the van: the
   * tiles guards watch now or during the next security phase, with the doors
   * as they are (watched) and with the doors to the outside held open, as a thief stepping
   * through holds them (atDoors), and with them held open now only (now).
   */
  function guardWatchByTurn(id: string): { state: State; watched: Set<string>; atDoors: Set<string>; now: Set<string> }[] {
    const key = (p: Point) => `${p.x},${p.y}`;
    let s = start(id);
    const ways = exits(s.map);
    const out: { state: State; watched: Set<string>; atDoors: Set<string>; now: Set<string> }[] = [];
    while (s.clock > 1 && !s.alarm) {
      // Every way in held open: doors stand open and windows are broken (#228).
      const held = (f: State['fixtures'][number]) => (f.kind === 'window' ? { ...f, broken: true } : { ...f, open: true });
      const open = { ...s, fixtures: s.fixtures.map((f) => (ways.some((w) => same(w, f.pos)) ? held(f) : f)) } as State;
      const guard = (w: { by: string }) => s.guards.some((g) => g.id === w.by);
      const seen = (t: State) => new Set([...allWatches(t).filter(guard), ...forecast(t).filter(guard)].flatMap((w) => w.tiles.map(key)));
      const now = new Set(allWatches(open).filter(guard).flatMap((w) => w.tiles.map(key)));
      out.push({ state: s, watched: seen(s), atDoors: seen(open), now });
      s = step(s, { kind: 'end' }).state;
    }
    return out;
  }

  it.each(everyId)(`%s: no guard ever watches a tile within ${VAN_CLEAR} of the van`, (id) => {
    const turns = guardWatchByTurn(id);
    const { map } = start(id);
    const vans = map.terrain.flatMap((t, i) => (t === 'van' ? [{ x: i % map.width, y: Math.floor(i / map.width) }] : []));
    const near = turns.flatMap(({ state, watched }) =>
      [...watched].filter((k) => {
        const [x, y] = k.split(',').map(Number) as [number, number];
        return vans.some((v) => chebyshev(v, { x, y }) <= VAN_CLEAR);
      }).map((k) => `turn ${state.turn}: ${k}`),
    );
    expect(near).toEqual([]);
  });

  it.each(everyId)(`%s: no guard ever watches the tiles just inside a door to the outside, and none watches its doorway on more than ${ENTRY_WATCH_SHARE * 100}% of turns`, (id) => {
    const turns = guardWatchByTurn(id);
    const s = start(id);
    const crowded = exits(s.map).flatMap((w) => {
      const inside = DIRS.map((d) => add(w, d)).filter((q) => terrainAt(s.map, q) === 'floor').map((p) => `${p.x},${p.y}`);
      const stepIn = turns.filter(({ now }) => inside.some((k) => now.has(k))).map(({ state }) => state.turn);
      const doorway = turns.filter(({ atDoors }) => atDoors.has(`${w.x},${w.y}`)).length;
      return [
        ...(stepIn.length > 0 ? [`${w.x},${w.y}: one step inside is watched on turns ${stepIn.join(' ')}`] : []),
        ...(doorway > ENTRY_WATCH_SHARE * turns.length ? [`${w.x},${w.y}: doorway watched on ${doorway} of ${turns.length} turns`] : []),
      ];
    });
    expect(crowded).toEqual([]);
  });
});

describe('museum 2', () => {
  it('is won without the Muscle or the alarm: the Grifter chats the print room guard round while the Forger swaps', () => {
    const r = decodeReplay(MUSEUM_2_CHAT_SWAP);
    expect(r.crew).not.toContain('muscle');
    expect(['chat', 'swap'].map((kind) => r.actions.some((a) => a.kind === kind))).toEqual([true, true]);
    const s = play(MUSEUM_2_CHAT_SWAP);
    expect([s.status, s.alarm]).toEqual(['won', null]);
  });

  it('is won without the Muscle, through the Hacker cutting the laser', () => {
    const r = decodeReplay(MUSEUM_2_NO_MUSCLE);
    expect(r.crew).not.toContain('muscle');
    expect(r.actions.some((a) => a.kind === 'cut')).toBe(true);
    expect(play(MUSEUM_2_NO_MUSCLE).status).toBe('won');
  });

  it('is won without the alarm through the front door, past the colonnade camera', () => {
    const s = play(MUSEUM_2_FRONT);
    expect([s.status, s.turn, s.alarm]).toEqual(['won', 15, null]);
  });

  it('is won without the alarm through the service door', () => {
    const s = play(MUSEUM_2_SERVICE);
    expect([s.status, s.turn, s.alarm]).toEqual(['won', 17, null]);
  });
});


describe('checked-in wins, the merge gate for winnability (#195)', () => {
  it('every hand-made and saved museum has at least one', () => {
    expect([...handMadeIds, ...savedIds].filter((id) => !WINS[id]?.length)).toEqual([]);
  });

  it.each(Object.entries(WINS).flatMap(([id, replays]) => replays.map((r) => [id, r] as const)))('%s is won by its checked-in replay', (id, replay) => {
    expect(decodeReplay(replay).seed).toBe(id);
    expect(play(replay).status).toBe('won');
  });
});

describe('saved museums', () => {
  it.each(Object.entries(SAVED_WINS))('%s is won', (_, [replay, turn]) => {
    const s = play(replay);
    expect([s.status, s.turn]).toEqual(['won', turn]);
  });
});
