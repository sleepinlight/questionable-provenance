// One test or more for every rule issue #2 covers: SPEC.md 3.1 to 3.4, 3.7,
// 3.8, Muscle and Safecracker, guards, mechanical doors and display cases.
// The alarm, evidence, the Forger and what the player knows (#6) are in
// alarm.test.ts.

import { describe, expect, it } from 'vitest';
import { moveOptions, reachOptions } from './preview.ts';
import { actionChoices, actionTiles, tileAnswer } from './choices.ts';
import { decodeReplay } from './replay.ts';
import { handMadeMuseum } from './museums/index.ts';
import { newState } from './museum.ts';
import { check, legalActions, step } from './step.ts';
import { end, move, put, run, setup } from './test-helpers.ts';
import type { Point, State, ThiefKind } from './types.ts';
import { nextTurn, playerView } from './view.ts';
import { allWatches, opaque, pathTo } from './world.ts';

/** A 11 by 6 room under a strip of street. The target's case is at 11,7. */
const OPEN = [
  '=VVV=========',
  '#############',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#..........T#',
  '#############',
];

/** Two rooms joined by a door at 6,4. */
const DOORS = (door: string) => [
  '=VVV=========',
  '#############',
  '#.....#.....#',
  '#.....#.....#',
  `#.....${door}.....#`,
  '#.....#.....#',
  '#.....#....T#',
  '#############',
];

const watched = (state: State, p: Point) => allWatches(state).some((w) => w.tiles.some((t) => t.x === p.x && t.y === p.y));
const guard = (state: State, id = 'g1') => state.guards.find((g) => g.id === id)!;

describe('moving (3.1, 3.2, section 4)', () => {
  it('covers up to the move range for 1 AP, 4 directions, never through walls', () => {
    let s = put(put(setup([], OPEN), 'muscle', 2, 3), 'safecracker', 2, 5);
    expect(check(s, move('muscle', 'EEEE'))).toMatch(/at most 3/);
    expect(check(s, move('safecracker', 'EEEE'))).toBeNull();
    expect(check(s, move('muscle', 'NN'))).toMatch(/cannot enter 2,1/);
    s = step(s, move('muscle', 'EEE')).state;
    expect(s.crew[0]).toMatchObject({ pos: { x: 5, y: 3 }, ap: 1 });
  });

  it('lets thieves act in any order until each has spent 2 AP, then refills AP on the next turn', () => {
    let s = put(put(setup([], OPEN), 'muscle', 2, 3), 'safecracker', 2, 5);
    s = run(s, [move('muscle', 'E'), move('safecracker', 'E'), move('muscle', 'E')]).state;
    expect(check(s, move('muscle', 'E'))).toMatch(/needs 1 AP, 0 left/);
    expect(check(s, move('safecracker', 'E'))).toBeNull();
    const r = step(s, end);
    expect(r.state.turn).toBe(2);
    expect(r.state.crew.map((t) => t.ap)).toEqual([2, 2, 2]);
    expect(r.events.map((e) => e.type)).toEqual(['turnEnded', 'turnStarted']);
  });

  it('lets thieves pass each other but not end on the same tile', () => {
    const s = put(put(setup([], OPEN), 'muscle', 2, 3), 'safecracker', 4, 3);
    expect(check(s, move('muscle', 'EE'))).toMatch(/another thief/);
    expect(check(s, move('muscle', 'EEE'))).toBeNull();
  });

  it('never changes the state it is given', () => {
    const s = put(setup(['guard g1 E 2,4 6,4'], OPEN), 'muscle', 9, 6);
    const before = structuredClone(s);
    step(s, move('muscle', 'WW'));
    step(s, end);
    expect(s).toEqual(before);
  });
});

describe('guard vision (3.3)', () => {
  it('is a 90 degree cone 5 tiles long, nothing behind', () => {
    const s = setup(['guard g1 E 2,4'], OPEN);
    expect(watched(s, { x: 7, y: 4 })).toBe(true); // 5 ahead
    expect(watched(s, { x: 8, y: 4 })).toBe(false); // 6 ahead
    expect(watched(s, { x: 6, y: 2 })).toBe(true); // 4 ahead, 2 aside
    expect(watched(s, { x: 3, y: 6 })).toBe(false); // 1 ahead, 2 aside: outside 90 degrees
    expect(watched(s, { x: 1, y: 4 })).toBe(false); // behind
  });

  it('is blocked by walls', () => {
    const grid = [...OPEN];
    grid[4] = '#.....#.....#';
    const s = setup(['guard g1 E 2,4'], grid);
    expect(watched(s, { x: 5, y: 4 })).toBe(true);
    expect(watched(s, { x: 7, y: 4 })).toBe(false);
  });

  it('sees a closed door but not through it', () => {
    const s = setup(['guard g1 E 2,4'], DOORS('+'));
    expect(watched(s, { x: 6, y: 4 })).toBe(true);
    expect(watched(s, { x: 7, y: 4 })).toBe(false);
  });

  it('checks a thief on every tile of a move, not only where it ends', () => {
    // From 3,6 north to 3,2: 3,5 is in the cone, 1 tile from the guard: a close look.
    const s = put(setup(['guard g1 E 2,4'], OPEN), 'safecracker', 3, 6);
    expect(watched(s, { x: 3, y: 2 })).toBe(false);
    const r = step(s, move('safecracker', 'NNNN'));
    expect(r.state.crew[1]!.pos).toEqual({ x: 3, y: 2 });
    expect(r.events.map((e) => e.type)).toEqual(['moved', 'seen', 'alarm']);
    expect(r.events).toContainEqual({ type: 'seen', thief: 'safecracker', by: 'g1', at: { x: 3, y: 5 } });
    expect(r.state.alarm).toMatchObject({ cause: 'close look' });
    expect(r.state.status).toBe('playing');
  });

  it('checks thieves on every tile a guard walks', () => {
    // Patrolling east 2 tiles; 8,2 comes into the cone, 5 tiles off, after the first step: a glimpse.
    const s = put(setup(['guard g1 E 2,4 6,4'], OPEN), 'muscle', 8, 2);
    expect(watched(s, { x: 8, y: 2 })).toBe(false);
    const r = step(s, end);
    expect(r.events).toContainEqual({ type: 'seen', thief: 'muscle', by: 'g1', at: { x: 8, y: 2 } });
    expect(r.events).toContainEqual({ type: 'glimpsed', thief: 'muscle', by: 'g1', at: { x: 8, y: 2 } });
    expect(guard(r.state)).toMatchObject({ pos: { x: 4, y: 4 }, mode: 'investigate', investigate: { x: 8, y: 2 }, doubted: true });
    expect(r.state.alarm).toBeNull();
  });

  it('sees a thief who opens a door into its view', () => {
    const s = put(setup(['guard g1 E 2,4'], DOORS('+')), 'safecracker', 8, 4);
    const r = step(s, move('safecracker', 'WW'));
    expect(r.state.crew[1]!.pos).toEqual({ x: 6, y: 4 });
    expect(r.events).toContainEqual({ type: 'seen', thief: 'safecracker', by: 'g1', at: { x: 6, y: 4 } });
  });
});

describe('guard patrols', () => {
  it('walk 2 tiles a turn along the loop, facing the way they step, through closed doors', () => {
    let s = setup(['guard g1 W 9,4 3,4'], DOORS('+'));
    s = step(s, end).state;
    expect(guard(s)).toMatchObject({ pos: { x: 7, y: 4 }, facing: 'W' });
    s = step(s, end).state;
    expect(guard(s).pos).toEqual({ x: 5, y: 4 });
    s = run(s, [end, end]).state; // reaches 3,4, turns back
    expect(guard(s)).toMatchObject({ pos: { x: 5, y: 4 }, facing: 'E' });
  });

  it('cannot pass a locked door', () => {
    const s = run(setup(['guard g1 W 9,4 3,4'], DOORS('L')), [end, end]).state;
    expect(guard(s).pos).toEqual({ x: 9, y: 4 });
  });

  it('closes a door behind whoever passes, so it blocks sight again', () => {
    let s = put(setup([], DOORS('+')), 'safecracker', 7, 4);
    s = step(s, move('safecracker', 'W')).state;
    expect(opaque(s, { x: 6, y: 4 })).toBe(false);
    s = step(s, move('safecracker', 'W')).state;
    expect(opaque(s, { x: 6, y: 4 })).toBe(true);
  });

  it('stay open behind a guard who walks through, until a thief closes one for 1 AP', () => {
    // g1 patrols from 4,4 east to 9,4, through the door at 6,4. g2 stands at 3,4 facing east; the Safecracker sees it.
    let s = put(setup(['guard g1 E 4,4 9,4', 'guard g2 E 3,4'], DOORS('+')), 'safecracker', 1, 2);
    s = run(s, [end, end]).state;
    expect(guard(s)).toMatchObject({ pos: { x: 8, y: 4 }, facing: 'E' });
    expect(s.fixtures[0]).toMatchObject({ kind: 'door', open: true });
    expect(opaque(s, { x: 6, y: 4 })).toBe(false);
    // g2 now sees through the empty doorway, and the next-turn toggle shows it.
    expect(watched(s, { x: 7, y: 4 })).toBe(true);
    expect(nextTurn(s).watched).toContainEqual({ x: 7, y: 4 });
    const shutCopy = structuredClone(s);
    if (shutCopy.fixtures[0]!.kind === 'door') shutCopy.fixtures[0]!.open = false;
    expect(nextTurn(shutCopy).watched).not.toContainEqual({ x: 7, y: 4 });

    // The Muscle, behind g1, closes the door before g2 can look at him.
    const close = { kind: 'close', thief: 'muscle', at: { x: 6, y: 4 } } as const;
    s = put(s, 'muscle', 7, 4);
    expect(legalActions(s)).toContainEqual(close);
    expect(check(put(structuredClone(s), 'muscle', 8, 3), close)).toBe('not next to the door');
    const r = step(s, close);
    expect(r.events).toEqual([{ type: 'doorClosed', thief: 'muscle', at: { x: 6, y: 4 } }]); // quiet, and unseen
    expect(r.state.crew[0]!.ap).toBe(1);
    expect(opaque(r.state, { x: 6, y: 4 })).toBe(true);
    expect(watched(r.state, { x: 7, y: 4 })).toBe(false);
    expect(check(r.state, close)).toBe('the door is not open');
  });

  it('cannot be closed on someone in the doorway, and thieves leave a closed door closed', () => {
    const s = put(put(setup([], DOORS('+')), 'muscle', 5, 4), 'safecracker', 6, 4);
    if (s.fixtures[0]!.kind === 'door') s.fixtures[0]!.open = true;
    expect(check(s, { kind: 'close', thief: 'muscle', at: { x: 6, y: 4 } })).toBe('someone is in the doorway');
    const shut = step(put(setup([], DOORS('+')), 'safecracker', 7, 4), move('safecracker', 'WW')).state;
    expect(shut.fixtures[0]).toMatchObject({ open: false });
  });

  it('are forecast exactly for the next-turn toggle', () => {
    // The Safecracker stands where she sees the guard, out of its cone.
    const s = put(setup(['guard g1 E 2,4 6,4'], OPEN), 'safecracker', 10, 7);
    const f = nextTurn(s);
    expect(f.guardPaths).toEqual([{ guard: 'g1', from: { x: 2, y: 4 }, path: [{ x: 3, y: 4 }, { x: 4, y: 4 }] }]);
    expect(f.watched).toContainEqual({ x: 9, y: 4 }); // 5 ahead of where it stops
    expect(playerView(s).watched).not.toContainEqual({ x: 9, y: 4 });
    expect(guard(step(s, end).state).pos).toEqual({ x: 4, y: 4 });
  });
});

describe('noise (3.4)', () => {
  it('reaches guards within the radius only; a knock is 4 tiles and costs 1 AP', () => {
    const s = put(setup(['guard g1 N 10,3', 'guard g2 N 11,3'], OPEN), 'safecracker', 6, 3);
    const r = step(s, { kind: 'knock', thief: 'safecracker' });
    expect(r.state.crew[1]!.ap).toBe(1);
    expect(r.events).toContainEqual({ type: 'noise', at: { x: 6, y: 3 }, radius: 4, cause: 'knock', guards: ['g1'] });
    expect(guard(r.state, 'g1')).toMatchObject({ mode: 'investigate', investigate: { x: 6, y: 3 } });
    expect(guard(r.state, 'g2').mode).toBe('patrol');
  });

  it('sends a guard to the source, to look around for one turn, then back to its post', () => {
    let s = put(setup(['guard g1 N 10,3'], OPEN), 'safecracker', 6, 3);
    s = step(s, { kind: 'knock', thief: 'safecracker' }).state;
    put(s, 'safecracker', 2, 0); // back to the van, out of sight
    s = step(s, end).state;
    expect(guard(s)).toMatchObject({ pos: { x: 8, y: 3 }, mode: 'investigate' });
    s = step(s, end).state;
    expect(guard(s)).toMatchObject({ pos: { x: 6, y: 3 }, mode: 'look' });
    const looked = step(s, end);
    s = looked.state;
    expect(looked.events.filter((e) => e.type === 'guardTurned').map((e) => (e as { facing: string }).facing)).toEqual([
      'N',
      'E',
      'S',
      'W',
    ]);
    expect(guard(s)).toMatchObject({ pos: { x: 6, y: 3 }, mode: 'patrol', investigate: null });
    s = run(s, [end, end, end]).state;
    expect(guard(s)).toMatchObject({ pos: { x: 10, y: 3 }, facing: 'N' });
  });

  it('never ends the heist by itself', () => {
    const s = put(setup(['guard g1 N 10,3'], OPEN), 'muscle', 9, 4);
    const r = step(s, { kind: 'knock', thief: 'muscle' });
    expect(r.state.status).toBe('playing');
  });
});

describe('display case and the target (section 5, 3.7, 3.8)', () => {
  const crewAp = (s: State, kind: ThiefKind) => s.crew.find((t) => t.kind === kind)!.ap;

  it('seals the target until opened, and nobody stands on it', () => {
    const s = put(setup([], OPEN), 'safecracker', 10, 7);
    expect(check(s, { kind: 'take', thief: 'safecracker' })).toMatch(/sealed/);
    expect(check(s, move('safecracker', 'E'))).toMatch(/cannot enter/);
  });

  it('opens silently for the Safecracker, and only for the Safecracker; the target is taken next turn', () => {
    const s = put(put(setup([], OPEN), 'safecracker', 10, 7), 'muscle', 11, 6);
    expect(check(s, { kind: 'crack', thief: 'muscle', at: { x: 11, y: 7 } })).toMatch(/Muscle cannot crack/);
    const r = run(s, [{ kind: 'crack', thief: 'safecracker', at: { x: 11, y: 7 } }, end, { kind: 'take', thief: 'safecracker' }]);
    expect(r.events.filter((e) => e.type === 'caseOpened' || e.type === 'targetTaken').map((e) => e.type)).toEqual(['caseOpened', 'targetTaken']);
    expect(r.state.target).toEqual({ at: null, holder: 'safecracker' });
    expect(check(r.state, { kind: 'take', thief: 'muscle' })).toMatch(/already taken/);
  });

  it("takes the Safecracker's whole turn on the target's case, and 1 AP on any other case (#86)", () => {
    const s = put(setup([], OPEN), 'safecracker', 10, 7);
    // A second, empty case at 9,7: museums have no glyph for one yet, so it is added directly.
    s.fixtures.push({ id: 'case-9-7', kind: 'case', pos: { x: 9, y: 7 }, open: false, smashed: false, fake: false });
    s.known.push('case-9-7');
    const target = { kind: 'crack', thief: 'safecracker' as const, at: { x: 11, y: 7 } };
    const other = { kind: 'crack', thief: 'safecracker' as const, at: { x: 9, y: 7 } };
    expect(crewAp(step(s, target).state, 'safecracker')).toBe(0);
    expect(crewAp(step(s, other).state, 'safecracker')).toBe(1);
    // With 1 AP left, the other case still opens and the target's case does not.
    const one = step(s, move('safecracker', 'N')).state;
    put(one, 'safecracker', 10, 7);
    expect(check(one, other)).toBeNull();
    expect(check(one, target)).toBe('crack needs 2 AP, 1 left');
    // Next to both cases, each instance reports its own cost, and the card's summary is the cheaper.
    const choice = actionChoices(s, 'safecracker').find((c) => c.kind === 'crack')!;
    const costAt = (x: number) => choice.actions.find((a) => a.action.at!.x === x)?.cost;
    expect([costAt(11), costAt(9), choice.cost]).toEqual([2, 1, 1]);
  });

  it("shows the info card 2 AP at the target's case and 1 AP elsewhere, with the reason when short (#86)", () => {
    const crack = (s: State) => actionChoices(s, 'safecracker').find((c) => c.kind === 'crack')!;
    const s = put(setup([], OPEN), 'safecracker', 10, 7);
    expect(crack(s)).toMatchObject({ cost: 2, why: null, actions: [{ action: { at: { x: 11, y: 7 } }, cost: 2 }] });
    const one = put(step(s, move('safecracker', 'N')).state, 'safecracker', 10, 7);
    expect(crack(one)).toMatchObject({ cost: 2, actions: [], why: 'needs 2 AP, 1 left.' });
    expect(crack(put(setup([], OPEN), 'safecracker', 5, 5))).toMatchObject({ cost: 1, actions: [] });
    expect(actionChoices(null, 'safecracker').find((c) => c.kind === 'crack')!.cost).toBe(1);
  });

  it('smashes loudly for anyone: noise 5', () => {
    const s = put(setup(['guard g1 N 6,7'], OPEN), 'muscle', 10, 7);
    const r = step(s, { kind: 'smash', thief: 'muscle', at: { x: 11, y: 7 } });
    expect(r.events).toContainEqual({ type: 'noise', at: { x: 11, y: 7 }, radius: 5, cause: 'smash', guards: ['g1'] });
    expect(r.state.fixtures.find((f) => f.kind === 'case')).toMatchObject({ smashed: true });
    expect(check(r.state, { kind: 'take', thief: 'muscle' })).toBeNull();
  });

  it('must be next to the thief who takes it', () => {
    const s = put(setup([], OPEN), 'safecracker', 9, 7);
    expect(check(s, { kind: 'take', thief: 'safecracker' })).toMatch(/not next/);
  });

  it('wins the moment its holder reaches the van, ignoring the rest of the move', () => {
    const yard = ['=VVV====', ',,,,,,,,', ',,,,,,T,'];
    let s = put(setup([], yard), 'safecracker', 5, 2);
    s = run(s, [{ kind: 'crack', thief: 'safecracker', at: { x: 6, y: 2 } }, end, { kind: 'take', thief: 'safecracker' }, end]).state;
    put(s, 'safecracker', 4, 1);
    // North onto the street at 4,0, west onto the van at 3,0, and west again.
    const r = step(s, move('safecracker', 'NWW'));
    expect(r.state.status).toBe('won');
    expect(r.state.crew[1]!.pos).toEqual({ x: 3, y: 0 });
    expect(r.events.map((e) => e.type)).toEqual(['moved', 'won']);
  });

  it('does not end the heist when a thief without the target reaches the van', () => {
    const s = put(put(setup([], OPEN), 'muscle', 4, 0), 'safecracker', 6, 3);
    expect(step(s, move('muscle', 'W')).state.status).toBe('playing');
  });

  it('slows anyone but the Muscle to 2 when heavy, and stops skills while carrying', () => {
    const base = put(put(setup(['target heavy Bust | Nobody | 2026 | note'], OPEN), 'safecracker', 10, 7), 'muscle', 2, 3);
    const opened = run(base, [{ kind: 'crack', thief: 'safecracker', at: { x: 11, y: 7 } }, end]).state;
    const s = step(opened, { kind: 'take', thief: 'safecracker' }).state;
    expect(check(s, move('safecracker', 'WWW'))).toMatch(/at most 2/);
    expect(check(s, move('safecracker', 'WW'))).toBeNull();
    expect(check(s, { kind: 'crack', thief: 'safecracker', at: { x: 11, y: 7 } })).toMatch(/carrying loot/);
    const m = step(put(structuredClone(opened), 'muscle', 11, 6), { kind: 'take', thief: 'muscle' }).state;
    expect(check(m, move('muscle', 'WWW'))).toBeNull();
  });
});

describe('locked doors (section 5)', () => {
  it('block thieves', () => {
    const s = put(setup([], DOORS('L')), 'muscle', 5, 4);
    expect(check(s, move('muscle', 'E'))).toMatch(/cannot enter 6,4/);
  });

  it('are picked silently by the Safecracker over a whole turn (2 AP)', () => {
    const s = put(put(setup([], DOORS('L')), 'safecracker', 5, 4), 'muscle', 5, 3);
    const pick = { kind: 'pick', thief: 'safecracker', at: { x: 6, y: 4 } } as const;
    expect(check(step(s, move('safecracker', 'W')).state, { ...pick, at: { x: 6, y: 4 } })).toMatch(/needs 2 AP/);
    expect(check(s, { ...pick, thief: 'muscle' })).toMatch(/Muscle cannot pick/);
    const r = step(s, pick);
    expect(r.events.map((e) => e.type)).toEqual(['doorPicked']);
    expect(r.state.crew[1]!.ap).toBe(0);
    expect(r.state.fixtures[0]).toMatchObject({ kind: 'door', locked: false, forced: false });
    expect(check(r.state, move('muscle', 'SE'))).toBeNull();
  });

  it('are forced loudly by the Muscle (noise 6), leaving a forced door', () => {
    const s = put(setup(['guard g1 N 11,2'], DOORS('L')), 'muscle', 5, 4);
    expect(check(put(structuredClone(s), 'safecracker', 7, 4), { kind: 'force', thief: 'safecracker', at: { x: 6, y: 4 } })).toMatch(
      /Safecracker cannot force/,
    );
    const r = step(s, { kind: 'force', thief: 'muscle', at: { x: 6, y: 4 } });
    expect(r.events).toContainEqual({ type: 'noise', at: { x: 6, y: 4 }, radius: 6, cause: 'force', guards: ['g1'] });
    expect(r.state.fixtures[0]).toMatchObject({ kind: 'door', locked: false, forced: true });
  });
});

describe('Muscle: subdue and drag (section 4)', () => {
  it('subdues an adjacent guard who cannot see them; the guard stays down and stops watching', () => {
    let s = put(setup(['guard g1 N 5,4 9,4'], OPEN), 'muscle', 5, 5);
    s = step(s, { kind: 'subdue', thief: 'muscle', at: { x: 5, y: 4 } }).state;
    expect(guard(s).subdued).toBe(true);
    expect(allWatches(s)).toEqual([]);
    s = run(s, [end, end]).state;
    expect(guard(s).pos).toEqual({ x: 5, y: 4 });
  });

  it('cannot subdue a guard who sees them', () => {
    const s = put(setup(['guard g1 N 5,4'], OPEN), 'muscle', 5, 3);
    expect(check(s, { kind: 'subdue', thief: 'muscle', at: { x: 5, y: 4 } })).toMatch(/can see/);
    expect(check(put(s, 'muscle', 6, 6), { kind: 'subdue', thief: 'muscle', at: { x: 5, y: 4 } })).toMatch(/not next/);
  });

  it('is offered every drag of the body next to the Muscle', () => {
    let s = put(setup(['guard g1 N 5,4'], OPEN), 'muscle', 5, 5);
    s = step(s, { kind: 'subdue', thief: 'muscle', at: { x: 5, y: 4 } }).state;
    const drags = legalActions(s).filter((a) => a.kind === 'drag');
    expect(drags).toContainEqual({ kind: 'drag', thief: 'muscle', at: { x: 5, y: 4 }, path: ['S', 'S'] });
    expect(drags).toContainEqual({ kind: 'drag', thief: 'muscle', at: { x: 5, y: 4 }, path: ['E'] });
    expect(drags.some((a) => a.path!.join('') === 'N')).toBe(false);
  });

  it('cannot double back onto the body, which has followed into the tile the Muscle left', () => {
    let s = put(setup(['guard g1 N 5,4'], OPEN), 'muscle', 5, 5);
    s = step(s, { kind: 'subdue', thief: 'muscle', at: { x: 5, y: 4 } }).state;
    // South to 5,6 pulls the body to 5,5; north again would be onto it.
    expect(check(s, { kind: 'drag', thief: 'muscle', at: { x: 5, y: 4 }, path: ['S', 'N'] })).toMatch(/onto the body/);
    expect(check(s, { kind: 'drag', thief: 'muscle', at: { x: 5, y: 4 }, path: ['S', 'E'] })).toBeNull();
  });

  it('drags a body up to 2 tiles, the body following into the tile they left', () => {
    let s = put(setup(['guard g1 N 5,4'], OPEN), 'muscle', 5, 5);
    s = step(s, { kind: 'subdue', thief: 'muscle', at: { x: 5, y: 4 } }).state;
    expect(check(s, { kind: 'drag', thief: 'muscle', at: { x: 5, y: 4 }, path: ['S', 'S', 'S'] })).toMatch(/at most 2/);
    const r = step(s, { kind: 'drag', thief: 'muscle', at: { x: 5, y: 4 }, path: ['S', 'S'] });
    expect(r.state.crew[0]!.pos).toEqual({ x: 5, y: 7 });
    expect(guard(r.state).pos).toEqual({ x: 5, y: 6 });
    expect(r.events.at(-1)).toEqual({
      type: 'dragged',
      thief: 'muscle',
      guard: 'g1',
      from: { x: 5, y: 4 },
      path: [
        { x: 5, y: 5 },
        { x: 5, y: 6 },
      ],
    });
  });
});

/** A van on a street, with room for a guard to walk round it. */
const STREET = ['===========', '=VVV=======', '===========', '#####T#####'];

describe('the van (3.1)', () => {
  it('lets thieves share a van tile, and nowhere else', () => {
    const s = setup([], STREET);
    expect(s.crew.map((t) => t.pos)).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
    expect(check(s, move('muscle', 'E'))).toBeNull();
    expect(moveOptions(s, 'muscle').map((o) => o.to)).toContainEqual({ x: 2, y: 1 });
    const out = put(put(setup([], STREET), 'muscle', 5, 2), 'safecracker', 6, 2);
    expect(check(out, move('muscle', 'E'))).toMatch(/another thief/);
  });

  it('takes in the holder who wins mid-move on a van tile another thief stands on (#26)', () => {
    const yard = ['=VVV====', ',,,,,,,,', ',,,,,,T,'];
    let s = put(setup([], yard), 'safecracker', 5, 2);
    s = run(s, [{ kind: 'crack', thief: 'safecracker', at: { x: 6, y: 2 } }, end, { kind: 'take', thief: 'safecracker' }, end]).state;
    put(put(s, 'safecracker', 4, 1), 'muscle', 3, 0);
    // Onto the street at 4,0, then the van at 3,0, where the Muscle waits.
    const r = step(s, move('safecracker', 'NWW'));
    expect(r.state.status).toBe('won');
    expect(r.state.crew.map((t) => t.pos)).toEqual([
      { x: 3, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  it('blocks sight like a wall, so nobody in it or behind it is seen', () => {
    const s = setup(['guard g1 E 0,1'], STREET);
    for (const x of [1, 2, 3, 4, 5]) expect(watched(s, { x, y: 1 })).toBe(false);
    expect(watched(s, { x: 1, y: 2 })).toBe(true);
    expect(opaque(s, { x: 2, y: 1 })).toBe(true);
  });

  it('keeps guards off its tiles: they walk round it, and no route may stop on it', () => {
    const s = setup(['guard g1 E 0,1 6,1'], STREET);
    const path = pathTo(s, { type: 'guard', id: 'g1' }, { x: 0, y: 1 }, { x: 6, y: 1 })!;
    expect(path).toHaveLength(8);
    let p = { x: 0, y: 1 };
    for (const d of path) {
      p = { x: p.x + (d === 'E' ? 1 : d === 'W' ? -1 : 0), y: p.y + (d === 'S' ? 1 : d === 'N' ? -1 : 0) };
      expect(p.y === 1 && p.x >= 1 && p.x <= 3).toBe(false);
    }
    expect(() => setup(['guard g1 E 2,1'], STREET)).toThrow(/not walkable/);
  });

  it('takes bodies: the Muscle drags a guard into it, including out of it, onto a van tile (Chaya, after #35)', () => {
    let s = put(setup(['guard g1 N 3,2'], STREET), 'muscle', 3, 1);
    s = step(s, { kind: 'subdue', thief: 'muscle', at: { x: 3, y: 2 } }).state;
    expect(check(s, { kind: 'drag', thief: 'muscle', at: { x: 3, y: 2 }, path: ['N'] })).toBeNull();
    const r = step(s, { kind: 'drag', thief: 'muscle', at: { x: 3, y: 2 }, path: ['W', 'S'] });
    expect(r.state.crew[0]!.pos).toEqual({ x: 2, y: 2 });
    expect(guard(r.state).pos).toEqual({ x: 2, y: 1 });
  });
});

describe('move previews (3.3)', () => {
  it('route around watched tiles, and count them when they cannot', () => {
    const s = put(setup(['guard g1 E 2,4'], OPEN), 'safecracker', 3, 6);
    const options = moveOptions(s, 'safecracker');
    expect(options.find((o) => o.to.x === 4 && o.to.y === 7)).toEqual({ to: { x: 4, y: 7 }, path: ['S', 'E'], exposed: 0 });
    expect(options.find((o) => o.to.x === 5 && o.to.y === 5)?.exposed).toBeGreaterThan(0);
  });

  const TRIO: ThiefKind[] = ['muscle', 'safecracker', 'acrobat'];
  const reach = (s: State, kind: ThiefKind) =>
    Object.fromEntries(reachOptions(s, kind).map((o) => [`${o.to.x},${o.to.y}`, o.moves]));

  it('reach this turn: each tile with the fewest moves, and a second move only from where the first may end', () => {
    const corridor = ['=VVV==========', '##############', '#............#', '#############T'];
    // The Muscle (move 3) cannot end on the Safecracker at 4,2, so the first move stops at 3,2 and the second at 6,2.
    const s = put(put(setup([], corridor, TRIO), 'muscle', 1, 2), 'safecracker', 4, 2);
    expect(reach(s, 'muscle')).toEqual({ '2,2': 1, '3,2': 1, '5,2': 2, '6,2': 2 });
    // The first move toward 6,2 is a legal move that stops short of the Safecracker.
    const first = reachOptions(s, 'muscle').find((o) => o.to.x === 6)!.first;
    expect(first).toEqual(['E', 'E']);
    expect(check(s, { kind: 'move', thief: 'muscle', path: first })).toBeNull();
    const spent = step(s, move('muscle', 'E')).state;
    expect(reach(spent, 'muscle')).toEqual({ '1,2': 1, '3,2': 1, '5,2': 1 });
    expect(reach(step(spent, move('muscle', 'W')).state, 'muscle')).toEqual({});
  });

  it('reach this turn: only the Acrobat steps over a row of benches', () => {
    const hall = ['=VVV=====', '#########', '#.......#', '#BBBBBBB#', '#.......#', '#......T#', '#########'];
    const s = put(put(setup([], hall, TRIO), 'acrobat', 1, 2), 'muscle', 7, 2);
    expect(Object.keys(reach(s, 'muscle')).every((k) => k.endsWith(',2'))).toBe(true);
    const acrobat = reach(s, 'acrobat');
    expect(acrobat['1,4']).toBe(1);
    expect(acrobat['6,5']).toBe(2);
    expect(acrobat['7,2']).toBeUndefined();
  });

  // The Muscle stands west of the door at 6,4; the east room is not surveyed (#141).
  const behindDoor = (header: string[], door: string, row = '#.....+.....#') =>
    put(setup(header, [...DOORS(door).slice(0, 4), row.replace('+', door), ...DOORS(door).slice(5)], TRIO), 'muscle', 5, 4);
  const legalEnds = (s: State) =>
    legalActions(s)
      .filter((a) => a.kind === 'move' && a.thief === 'muscle')
      .map((a) => a.path!.reduce((p, d) => ({ x: p.x + (d === 'E' ? 1 : d === 'W' ? -1 : 0), y: p.y + (d === 'S' ? 1 : d === 'N' ? -1 : 0) }), { x: 5, y: 4 }));

  it('do not reveal an unseen guard: the outline has no hole where it stands (#141)', () => {
    const hidden = behindDoor(['guard g1 E 8,4'], '+');
    expect(playerView(hidden).guards).toEqual([]);
    expect(reach(hidden, 'muscle')).toMatchObject({ '8,4': 1, '9,4': 2, '11,4': 2 });
    expect(moveOptions(hidden, 'muscle').map((o) => o.to)).toContainEqual({ x: 8, y: 4 });
    // The rules still know: no legal move the bots are offered ends on or passes through the guard.
    expect(legalEnds(hidden)).not.toContainEqual({ x: 8, y: 4 });
    // With no door between, the guard is in sight and a hole again.
    const seen = behindDoor(['guard g1 E 8,4'], '.');
    expect(playerView(seen).guards.map((g) => g.id)).toEqual(['g1']);
    expect(reach(seen, 'muscle')['8,4']).toBeUndefined();
  });

  it('a move into a guard the crew has not seen stops before it, costs its AP and shows the guard (#141)', () => {
    const hidden = behindDoor(['guard g1 E 8,4'], '+');
    expect(check(hidden, move('muscle', 'EEE'))).toBeNull();
    const r = step(hidden, move('muscle', 'EEE'));
    const muscle = r.state.crew.find((t) => t.kind === 'muscle')!;
    expect(muscle.pos).toEqual({ x: 7, y: 4 });
    expect(muscle.ap).toBe(1);
    expect(r.events).toContainEqual({ type: 'moveBlocked', thief: 'muscle', at: { x: 7, y: 4 }, by: 'Guard g1' });
    expect(playerView(r.state).guards.map((g) => g.id)).toEqual(['g1']);
    // Once the crew knows the guard is there, the same order is refused, as any known blocker is.
    expect(check(r.state, move('muscle', 'EEE'))).toMatch(/cannot enter/);
    // A guard just past the doorway stops the thief in it, and the AP is still spent.
    const door = step(behindDoor(['guard g1 E 7,4'], '+'), move('muscle', 'EE'));
    expect(door.state.crew.find((t) => t.kind === 'muscle')).toMatchObject({ pos: { x: 6, y: 4 }, ap: 1 });
  });

  it('do not reveal an off-plan bench: the outline crosses it until it is seen (#141)', () => {
    const bench = '#.....+..B..#';
    const offPlan = behindDoor(['offplan 9,4'], '+', bench);
    expect(playerView(offPlan).fixtures.some((f) => f.pos.x === 9 && f.pos.y === 4)).toBe(false);
    expect(reach(offPlan, 'muscle')).toMatchObject({ '9,4': 2, '10,4': 2, '11,4': 2 });
    expect(legalEnds(offPlan)).not.toContainEqual({ x: 9, y: 4 });
    // On the plan, the same bench is a hole, and walking round it puts 10,4 out of reach.
    const onPlan = behindDoor([], '+', bench);
    expect(reach(onPlan, 'muscle')).toMatchObject({ '8,4': 1, '10,3': 2 });
    expect(reach(onPlan, 'muscle')['9,4']).toBeUndefined();
    expect(reach(onPlan, 'muscle')['10,4']).toBeUndefined();
  });
});

describe('the watched tint, as the crew knows the museum (3.3, 3.10, #141)', () => {
  // A guard at 5,4 inside a hall no thief has seen into faces south, where a
  // column at 5,6 stands in his way. The crew sees him on the security
  // monitors (3.10), not the hall itself.
  const hall = (header: string[]) => {
    const s = setup(
      ['room a Hall', 'guard g1 S 5,4', ...header],
      [
        '=VVV=========',
        ',,,,,,,,,,,,,',
        ',,,,,,,,,,,,,',
        '#############',
        '#aaaaaaaaaaa#',
        '#aaaaaaaaaaa#',
        '#aaaaIaaaaaa#',
        '#aaaaaaaaaaa#',
        '#aaaaaaaaaaT#',
        '#############',
      ],
      ['hacker', 'muscle', 'safecracker'],
    );
    s.monitors = s.turn;
    return s;
  };
  const has = (tiles: Point[], x: number, y: number) => tiles.some((p) => p.x === x && p.y === y);

  it('runs past a column the crew has not seen, now and next turn', () => {
    const s = hall(['offplan 5,6']);
    const view = playerView(s);
    expect(view.guards.map((g) => g.id)).toEqual(['g1']);
    expect(view.surveyed).toEqual([]);
    expect(view.fixtures.some((f) => f.pos.x === 5 && f.pos.y === 6)).toBe(false);
    // The guard really cannot see past the column...
    expect(watched(s, { x: 5, y: 7 })).toBe(false);
    // ...but the crew does not know it is there, so the tint does not stop at it.
    expect(has(view.watched, 5, 7)).toBe(true);
    expect(has(nextTurn(s).watched, 5, 7)).toBe(true);
  });

  it('stops at the column once it is on the plan', () => {
    const s = hall([]);
    expect(has(playerView(s).watched, 5, 5)).toBe(true);
    expect(has(playerView(s).watched, 5, 7)).toBe(false);
    expect(has(nextTurn(s).watched, 5, 7)).toBe(false);
  });
});

describe('what a click on a tile does, as the crew knows it (#141, #162)', () => {
  it('past an unseen guard is a move, not out of reach', () => {
    const s = put(
      setup(['guard g1 E 8,4'], ['=VVV=========', '#############', '#.....#.....#', '#.....#.....#', '#.....+.....#', '#.....#.....#', '#.....#....T#', '#############'], ['muscle', 'safecracker', 'acrobat']),
      'muscle',
      5,
      4,
    );
    const a = tileAnswer(s, 'muscle', { x: 9, y: 4 });
    expect(a.left).toMatchObject({ kind: 'act', text: expect.stringMatching(/^2 moves away/) });
    expect(a.why).toBeNull();
    expect(tileAnswer(s, 'muscle', { x: 8, y: 4 }).left).toMatchObject({ kind: 'act', text: 'move 3, 1 AP' });
  });

  it('names a lit laser in the way, not the move range (#188)', () => {
    // Museum 2: the Forger north of the lit laser in the spine's gap at 12-14,14, with the gallery behind it in range.
    const s = put(newState(handMadeMuseum('museum-2'), ['forger', 'acrobat', 'muscle'], 'museum-2'), 'forger', 13, 12);
    const past = tileAnswer(s, 'forger', { x: 13, y: 16 });
    expect(past.left).toBeNull();
    expect(past.why).toBe("Laser line blocks Forger's way.");
    // The beam itself, like a column in range, is only named, as on main (#206 code review).
    const beam = tileAnswer(s, 'forger', { x: 13, y: 14 });
    expect([beam.name, beam.why]).toEqual(['Laser line', null]);
    // Only walls stand between her and the colonnade, so that is still out of reach.
    expect(tileAnswer(s, 'forger', { x: 13, y: 10 }).why).toBe("Out of Forger's reach this move (4 tiles).");
    // The Acrobat walks through lit beams, so for her the same tile is a move.
    expect(tileAnswer(put(s, 'acrobat', 12, 12), 'acrobat', { x: 12, y: 16 }).left).toMatchObject({ kind: 'act' });
  });

  it('says why the thief cannot afford what she could do here, and keeps the loud fallback on the right', () => {
    // The Safecracker next to the target's case with 1 AP: opening it takes 2.
    const r = decodeReplay('qp1~museum-1~SMF~end_Smove.pEEEE_Smove.pEESS_end_end_Smove.pSSSW_end_Smove.pSSSS_Smove.pESSW_end_Smove.pWSSS_Smove.pWSSE_end_Smove.pES');
    let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
    for (const a of r.actions) s = step(s, a).state;
    const a = tileAnswer(s, 'safecracker', { x: 15, y: 18 });
    expect(a.left).toBeNull();
    expect(a.blocked).toEqual(['Open case: needs 2 AP, 1 left.']);
    expect(a.right).toMatchObject({ kind: 'act', text: 'smash, loud', loud: true });
    expect(a.note).toBe('Display case, with the piece\nright-click: smash, loud\nOpen case: needs 2 AP, 1 left.');
  });

  it('names a skill the piece stops, without trying it, when the thief carries the piece (code review of #158)', () => {
    const s = put(setup([], ['=VVV========', '############', '#....L.....#', '#.........T#', '############'], ['safecracker', 'muscle', 'forger']), 'safecracker', 4, 2);
    s.target = { at: null, holder: 'safecracker' };
    // Peeking is no skill, so it stays the click; picking is listed as stopped by the piece, and nothing throws.
    expect(tileAnswer(s, 'safecracker', { x: 5, y: 2 }).left).toMatchObject({ kind: 'act', text: 'peek' });
    expect(actionChoices(s, 'safecracker').find((c) => c.kind === 'pick')?.blocked.map((b) => b.why)).toEqual(['not while carrying the piece.']);
    expect(actionTiles(s, 'safecracker').some((t) => t.tile.x === 5 && t.tile.y === 2)).toBe(true);
  });

  it('says why a skill cannot be done even when another click takes the slot (#162 playtest)', () => {
    // The Safecracker beside museum 1's locked door at 7,5 with 1 AP: peek is the click, pick needs 2 AP.
    const r = decodeReplay('qp1~museum-1~MSF~Smove.pSWWW_Smove.pWWSS_end_Sknock');
    let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
    for (const a of r.actions) s = step(s, a).state;
    const a = tileAnswer(s, 'safecracker', { x: 7, y: 5 });
    expect(a.left).toMatchObject({ kind: 'act', text: 'peek' });
    expect(a.blocked).toEqual(['Pick lock: needs 2 AP, 1 left.']);
    expect(a.note).toContain('Pick lock: needs 2 AP, 1 left.');
  });

  it("hands the heist screen a click's mini-game with the click (#71)", () => {
    // The Safecracker beside museum 1's mechanical lock at 7,5 with 2 AP: the click picks it, an unwired pin game.
    const r = decodeReplay('qp1~museum-1~MSF~Smove.pSWWW_Smove.pWWSS_end');
    let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
    for (const a of r.actions) s = step(s, a).state;
    const a = tileAnswer(s, 'safecracker', { x: 7, y: 5 });
    expect(a.left).toMatchObject({ kind: 'act', action: { kind: 'pick' }, challenge: { game: 'pins', wired: false } });
    expect(a.right).toMatchObject({ kind: 'act', action: { kind: 'peek' }, challenge: null });
  });
});
