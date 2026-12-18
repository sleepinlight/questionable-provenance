// Night staff (#51): they walk a loop like a patrolling guard, block tiles
// both ways, guards plan round them, and they see, hear and start nothing.

import { describe, expect, it } from 'vitest';
import { newState, parseMuseum } from './museum.ts';
import NIGHT_STAFF from './test-museums/night-staff.txt?raw';
import { decodeReplay } from './replay.ts';
import { check, step } from './step.ts';
import { end, move, put, run, setup } from './test-helpers.ts';
import { renderText } from './text.ts';
import type { State } from './types.ts';
import { nextTurn, playerView } from './view.ts';
import { allWatches } from './world.ts';

/** A corridor row 3 between two rooms; the target's case is at 11,6. */
const HALL = [
  '=VVV=========',
  '#############',
  '#...........#',
  '#...........#',
  '#...........#',
  '#############',
  '#..........T#',
  '#############',
];

const staff = (s: State, id = 'c1') => s.npcs.find((n) => n.id === id)!;

describe('night staff (#51)', () => {
  it('walk their loop one tile a phase, turning at each waypoint', () => {
    let s = setup(['staff c1 cleaner E 2,3 5,3'], HALL);
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      s = step(s, end).state;
      seen.push(`${staff(s).pos.x},${staff(s).pos.y}`);
    }
    expect(seen).toEqual(['3,3', '4,3', '5,3', '4,3', '3,3', '2,3', '3,3', '4,3']);
    expect(staff(s).facing).toBe('E');
  });

  it('emit npcMoved, never guardMoved, and a single waypoint stays put', () => {
    const s = setup(['staff c1 cleaner E 2,3 5,3', 'staff m1 maintenance W 8,2'], HALL);
    const r = step(s, end);
    expect(r.events.filter((e) => e.type === 'npcMoved')).toEqual([
      { type: 'npcMoved', npc: 'c1', from: { x: 2, y: 3 }, path: [{ x: 3, y: 3 }], facing: 'E' },
    ]);
    expect(r.events.some((e) => e.type === 'guardMoved')).toBe(false);
    expect(staff(r.state, 'm1').pos).toEqual({ x: 8, y: 2 });
  });

  it('block thieves: no move into or through their tile', () => {
    const s = put(setup(['staff m1 maintenance W 5,3'], HALL), 'muscle', 3, 3);
    expect(check(s, move('muscle', 'EE'))).toMatch(/cannot enter 5,3/);
    expect(check(s, move('muscle', 'E'))).toBeNull();
  });

  it('stop rather than walk into a thief, and carry on once the way is clear', () => {
    let s = put(setup(['staff c1 cleaner E 2,3 6,3'], HALL), 'muscle', 3, 3);
    s = step(s, end).state;
    expect(staff(s).pos).toEqual({ x: 2, y: 3 });
    s = run(s, [move('muscle', 'N'), end]).state;
    expect(staff(s).pos).toEqual({ x: 3, y: 3 });
  });

  it('stop rather than walk into a guard, and a guard never walks into them', () => {
    // A corridor one tile wide: the guard and the cleaner walk at each other.
    const NARROW = ['=VVV=========', '#############', '#...........#', '###.......###', '#############', '#..........T#', '#############'];
    let s = setup(['guard g1 W 9,3 3,3', 'staff c1 cleaner E 3,3 9,3'], NARROW.map((r, y) => (y === 2 ? '#############' : r)));
    for (let i = 0; i < 6; i++) {
      s = step(s, end).state;
      expect(s.guards[0]!.pos).not.toEqual(staff(s).pos);
    }
    // They met and neither can pass.
    expect(Math.abs(s.guards[0]!.pos.x - staff(s).pos.x)).toBe(1);
  });

  it('guards plan their patrol round them where there is room', () => {
    const s = setup(['guard g1 E 2,3 10,3', 'staff m1 maintenance W 4,3'], HALL);
    const r = run(s, [end, end, end]);
    const path = r.events.flatMap((e) => (e.type === 'guardMoved' ? e.path : []));
    expect(path).toHaveLength(6);
    expect(path).not.toContainEqual({ x: 4, y: 3 });
    expect(r.state.guards[0]!.pos.x).toBeGreaterThan(4);
  });

  it('see nothing, hear nothing, and start nothing', () => {
    let s = put(setup(['staff c1 cleaner W 6,3 2,3'], HALL), 'muscle', 5, 3);
    expect(allWatches(s).some((w) => w.by === 'c1')).toBe(false);
    s = run(s, [{ kind: 'knock', thief: 'muscle' }]).state;
    const r = run(s, [end, end, end]);
    expect(r.events.some((e) => e.type === 'seen' || e.type === 'glimpsed' || e.type === 'alarm' || e.type === 'guardAlerted')).toBe(false);
    expect(r.state.alarm).toBeNull();
    expect(r.state.inView).toEqual([]);
  });

  it('do not block sight', () => {
    // Staff stand between the guard and the thief: the guard still sees the thief.
    const s = put(setup(['guard g1 E 2,3', 'staff m1 maintenance W 4,3'], HALL), 'muscle', 7, 3);
    const r = step(s, move('muscle', 'W'));
    expect(r.events.some((e) => e.type === 'glimpsed' && e.by === 'g1')).toBe(true);
  });

  it('show like guards: only while a thief sees them, with their next walk on the next-turn toggle', () => {
    const s = setup(['staff c1 cleaner E 2,3 6,3'], HALL);
    expect(playerView(s).npcs).toEqual([]); // the crew is in the van, behind a wall
    expect(nextTurn(s).npcPaths).toEqual([]);
    const near = put(setup(['staff c1 cleaner E 2,3 6,3'], HALL), 'muscle', 2, 2);
    expect(playerView(near).npcs).toEqual([{ id: 'c1', kind: 'cleaner', pos: { x: 2, y: 3 }, facing: 'E' }]);
    expect(nextTurn(near).npcPaths).toEqual([{ npc: 'c1', from: { x: 2, y: 3 }, path: [{ x: 3, y: 3 }] }]);
    expect(nextTurn(near).watched).toEqual([]);
  });

  it('leave footsteps when heard but not seen', () => {
    // The thief is in the lower room; the cleaner walks the corridor out of sight.
    const s = put(setup(['staff c1 cleaner E 2,3 6,3'], HALL), 'muscle', 3, 6);
    const r = step(s, end);
    expect(r.state.footsteps).toEqual([{ x: 3, y: 3 }]);
  });

  it('leave doors as they found them: a closed door is open only while they stand in it, an open one stays open', () => {
    // Two rooms joined by a door at 6,3; the guard looks east along row 3 through it.
    const DOOR = ['=VVV=========', '#############', '#.....#.....#', '#.....+.....#', '#.....#.....#', '#..........T#', '#############'];
    let s = setup(['guard g1 E 2,3', 'staff c1 cleaner E 5,3 8,3'], DOOR);
    const door = () => s.fixtures.find((f) => f.kind === 'door')!;
    const guardSees = (x: number) => allWatches(s).some((w) => w.by === 'g1' && w.tiles.some((p) => p.x === x && p.y === 3));
    expect(guardSees(7)).toBe(false);
    s = step(s, end).state; // the cleaner steps into the doorway
    expect(staff(s).pos).toEqual({ x: 6, y: 3 });
    expect(guardSees(7)).toBe(true); // past the door: it stands open while she is in it
    s = step(s, end).state; // and through it
    expect(staff(s).pos).toEqual({ x: 7, y: 3 });
    expect(guardSees(7)).toBe(false);
    expect(door()).toMatchObject({ open: false });
    // A door standing open stays open behind them.
    s = setup(['guard g1 E 2,3', 'staff c1 cleaner E 5,3 8,3'], DOOR);
    (s.fixtures.find((f) => f.kind === 'door') as { open: boolean }).open = true;
    s = run(s, [end, end]).state;
    expect(door()).toMatchObject({ open: true });
    expect(guardSees(7)).toBe(true);
  });

  it('cannot be shut in: a thief cannot close a door onto staff standing in it', () => {
    const DOOR = ['=VVV=========', '#############', '#.....#.....#', '#.....+.....#', '#.....#.....#', '#..........T#', '#############'];
    const s = put(setup(['staff m1 maintenance W 6,3'], DOOR), 'muscle', 5, 3);
    (s.fixtures.find((f) => f.kind === 'door') as { open: boolean }).open = true;
    expect(check(s, { kind: 'close', thief: 'muscle', at: { x: 6, y: 3 } })).toBe('someone is in the doorway');
  });

  it('show as & in the text rendering', () => {
    const s = setup(['staff c1 cleaner E 2,3 6,3'], HALL);
    expect(renderText(s, { rulers: false }).split('\n')[4]).toBe('#.&.........#');
  });
});

describe('the night staff test museum', () => {
  const museum = parseMuseum('night-staff', NIGHT_STAFF);
  const WIN = 'qp1~night-staff~SMF~Smove.pSEEE_Smove.pESSS_end_Smove.pSE_end_end_Smove.pEEEE_Smove.pEEEE_end_Smove.pESS_Scrack.a17-8_end_Stake_end_end_end_end_end_Smove.pNNWW_Smove.pWWWW_end_Smove.pWWWW_Smove.pNNNN_end_Smove.pWWN';

  it('is won cleanly by waiting for the cleaner to step aside, going in and coming out', () => {
    const r = decodeReplay(WIN);
    let s = newState(museum, r.crew, r.seed);
    for (const a of r.actions) s = step(s, a).state;
    expect(s.status).toBe('won');
    expect(s.alarm).toBeNull();
    expect(s.turn).toBe(13);
  });

  it('runs into the cleaner when the crew leaves one turn sooner', () => {
    const early = WIN.replace('Stake_end_end_end_end_end_', 'Stake_end_end_end_end_');
    const r = decodeReplay(early);
    let s = newState(museum, r.crew, r.seed);
    const why = r.actions.map((a) => {
      const w = check(s, a);
      if (w === null) s = step(s, a).state;
      return w;
    });
    expect(why.find((w) => w !== null)).toMatch(/cannot enter 10,6/);
  });

  it('cannot be crossed while the cleaner stands in the corridor', () => {
    let s = newState(museum, ['safecracker', 'muscle', 'forger'], 'night-staff');
    s = run(s, [move('safecracker', 'SEEE'), move('safecracker', 'ESSS'), end]).state;
    expect(staff(s).pos).toEqual({ x: 10, y: 6 });
    s = step(s, move('safecracker', 'S')).state;
    expect(check(s, move('safecracker', 'EEEE'))).toMatch(/cannot enter 10,6/);
  });
});
