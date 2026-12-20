// The Hacker, cameras, terminals and electronic doors (#7, SPEC.md 3.3,
// 3.10, sections 4 and 5), and the test museum where looping the camera is
// the only clean way into the gallery.

import { describe, expect, it } from 'vitest';
import { actionChoices } from '../choices.ts';
import { doorLocked } from './electronic-door.ts';
import { laserCut } from './laser.ts';
import { newState, parseMuseum } from '../museum.ts';
import { decodeReplay } from '../replay.ts';
import { challengeFor, check, legalActions, step } from '../step.ts';
import { end, move, put, run, setup } from '../test-helpers.ts';
import HACKER from '../test-museums/hacker.txt?raw';
import LASER_CUT from '../test-museums/laser-cut.txt?raw';
import type { Action, Point, State } from '../types.ts';
import { playerView } from '../view.ts';
import { allWatches, canEnter, passable } from '../world.ts';

const watched = (s: State, p: Point) => allWatches(s).some((w) => w.tiles.some((t) => t.x === p.x && t.y === p.y));
const camera = (s: State) => s.fixtures.find((f) => f.kind === 'camera')!;
const edoor = (s: State) => s.fixtures.find((f) => f.kind === 'edoor')!;
const loop: Action = { kind: 'loop', thief: 'hacker', at: { x: 4, y: 2 } };

/** A room with a camera at 4,2 sweeping S and E, and a terminal at 1,2 wired to it. */
const ROOM = (header: string[] = ['camera 4,2 S E', 'wire 1,2 4,2']) =>
  setup(header, ['=VVV=======', '###########', '#D..C.....#', '#.........#', '#.........#', '#.........#', '#........T#', '###########'], [
    'hacker',
    'safecracker',
    'muscle',
  ]);

describe('cameras (3.3)', () => {
  it('see a cone 6 tiles long and sweep between their two facings every security phase', () => {
    let s = ROOM();
    expect(watched(s, { x: 4, y: 6 })).toBe(true);
    expect(watched(s, { x: 9, y: 2 })).toBe(false);
    const r = step(s, end);
    s = r.state;
    expect(r.events).toContainEqual({ type: 'cameraTurned', camera: camera(s).id, facing: 'E' });
    expect(watched(s, { x: 9, y: 2 })).toBe(true);
    expect(watched(s, { x: 4, y: 6 })).toBe(false);
    s = step(s, end).state;
    expect(camera(s)).toMatchObject({ facing: 'S' });
  });

  it('stand on a post nobody walks onto, and send the nearest guard when they see a thief', () => {
    let s = ROOM(['camera 4,2 S E', 'wire 1,2 4,2', 'guard g1 E 8,6']);
    expect(passable(s, { x: 4, y: 2 }, { type: 'thief', kind: 'muscle' })).toBe(false);
    s = put(s, 'muscle', 7, 3);
    const r = step(s, move('muscle', 'WWW'));
    expect(r.events.some((e) => e.type === 'seen' && e.by === camera(s).id)).toBe(true);
    expect(r.state.guards[0]).toMatchObject({ mode: 'investigate', doubted: true });
    expect(r.state.alarm).toBeNull();
  });
});

describe('the Hacker at a terminal (section 4)', () => {
  it('loops a wired camera from next to the terminal, for 1 AP every turn', () => {
    let s = put(ROOM(), 'hacker', 3, 3);
    expect(check(s, loop)).toMatch(/not at a terminal wired to it/);
    s = put(s, 'hacker', 2, 2);
    expect(legalActions(s)).toContainEqual(loop);
    const choice = actionChoices(s, 'hacker').find((c) => c.kind === 'loop')!;
    expect(choice).toMatchObject({ cost: 1, perTurn: true, own: true, actions: [{ action: loop, cost: 1, challenge: { game: 'wires', wired: true } }] });
    expect(check(s, { ...loop, thief: 'safecracker' })).toMatch(/Safecracker cannot loop/);
    s = step(s, loop).state;
    expect(watched(s, { x: 4, y: 6 })).toBe(false);
    expect(check(s, loop)).toMatch(/already held this turn/);
  });

  it('refuses a camera wired to no terminal next to her', () => {
    const s = put(ROOM(['camera 4,2 S E']), 'hacker', 2, 2);
    expect(check(s, loop)).toMatch(/not at a terminal wired to it/);
    expect(actionChoices(s, 'hacker').find((c) => c.kind === 'loop')).toMatchObject({ actions: [], why: 'sit at a terminal wired to a camera.' });
  });

  it('holds through the security phase and the next turn, then lets go unless she pays again', () => {
    let s = step(put(ROOM(), 'hacker', 2, 2), loop).state;
    s = step(s, end).state;
    // Turn 2: the camera swept east, still looped, though she has not paid yet.
    expect(camera(s)).toMatchObject({ facing: 'E', hacked: 1 });
    expect(watched(s, { x: 9, y: 2 })).toBe(false);
    // Paid again: holds through the next security phase.
    const kept = step(step(s, loop).state, end).state;
    expect(camera(kept)).toMatchObject({ facing: 'S', hacked: 2 });
    expect(watched(kept, { x: 4, y: 6 })).toBe(false);
    // Not paid: lets go before the guards walk.
    const r = step(s, end);
    expect(camera(r.state)).toMatchObject({ facing: 'S', hacked: 0 });
    expect(watched(r.state, { x: 4, y: 6 })).toBe(true);
  });

  it('lets go the moment she moves, so a thief in view is seen at once', () => {
    let s = put(put(ROOM(['camera 4,2 S E', 'wire 1,2 4,2', 'guard g1 E 8,6']), 'hacker', 2, 2), 'muscle', 4, 5);
    s = step(s, loop).state;
    expect(watched(s, { x: 4, y: 5 })).toBe(false);
    const r = step(s, move('hacker', 'S'));
    expect(camera(r.state).hacked).toBe(0);
    expect(r.events.some((e) => e.type === 'seen' && e.thief === 'muscle')).toBe(true);
  });

  it('holds one effect at a time: overriding a door ends the loop', () => {
    let s = put(TWO_ROOMS('E'), 'hacker', 1, 3);
    s = step(s, { kind: 'loop', thief: 'hacker', at: { x: 2, y: 4 } }).state;
    s = step(s, override).state;
    expect(camera(s).hacked).toBe(0);
    expect(edoor(s).hacked).toBe(1);
  });
});

/** Two rooms joined by an electronic door at 5,3; a terminal at 1,2 wired to it and to a camera at 2,4 facing east. */
const TWO_ROOMS = (door: 'E' | 'U', header: string[] = []) =>
  setup(
    ['camera 2,4 E', 'wire 1,2 2,4 5,3', ...header],
    ['=VVV========', '############', '#D...#.....#', `#....${door}.....#`, '#.C..#....T#', '############'],
    ['hacker', 'safecracker', 'muscle'],
  );
const override: Action = { kind: 'override', thief: 'hacker', at: { x: 5, y: 3 } };
const DOOR = { x: 5, y: 3 };

describe('logging in (3.11)', () => {
  const terminal = (s: State) => s.fixtures.find((f) => f.kind === 'terminal')!;
  const seated = () => step(put(TWO_ROOMS('E'), 'hacker', 1, 3), loopAt).state;
  const loopAt: Action = { kind: 'loop', thief: 'hacker', at: { x: 2, y: 4 } };

  it('opens the wired "wires" game on the terminal the first time she works it after sitting down', () => {
    const s = put(TWO_ROOMS('E'), 'hacker', 1, 3);
    for (const a of [loopAt, override]) {
      expect(challengeFor(s, a)).toMatchObject({ game: 'wires', wired: true, fixture: terminal(s).id, note: 'Wired: third fumble trips the alarm.' });
    }
  });

  it('never opens one on the upkeep: renewing a hold, switching device, or after a hold lapses in her seat', () => {
    let s = seated();
    expect(challengeFor(s, override)).toBeNull();
    s = step(s, end).state;
    expect(challengeFor(s, loopAt)).toBeNull();
    expect(actionChoices(s, 'hacker').find((c) => c.kind === 'loop')!.actions[0]!.challenge).toBeNull();
    // Unpaid for a turn: the hold lapses, but she never stood up.
    s = step(s, end).state;
    expect(camera(s).hacked).toBe(0);
    expect(challengeFor(s, loopAt)).toBeNull();
    expect(check(s, { ...loopAt, fumbles: 1 })).toMatch(/no mini-game to fumble/);
  });

  it('asks again once she has moved and sat back down', () => {
    let s = step(seated(), move('hacker', 'S')).state;
    s = step(step(s, end).state, move('hacker', 'N')).state;
    expect(challengeFor(s, loopAt)).toMatchObject({ game: 'wires' });
  });

  it('opens one on the security monitors when she sits down there, and not on the next turn', () => {
    let s = put(newState(parseMuseum('hacker', HACKER), ['hacker', 'safecracker', 'muscle'], 'login'), 'hacker', 15, 4);
    const watch: Action = { kind: 'monitors', thief: 'hacker' };
    const security = s.fixtures.find((f) => f.kind === 'terminal' && f.security)!;
    expect(challengeFor(s, watch)).toMatchObject({ game: 'wires', wired: true, fixture: security.id });
    s = step(step(s, watch).state, end).state;
    expect(challengeFor(s, watch)).toBeNull();
  });

  it('trips the alarm on the third fumble of a log-in, and the action still happens', () => {
    const s = put(TWO_ROOMS('E'), 'hacker', 1, 3);
    const forgiven = step(s, { ...loopAt, fumbles: 2 }).state;
    expect(forgiven.alarm).toBeNull();
    const r = step(s, { ...loopAt, fumbles: 3 });
    expect(r.state.alarm).toMatchObject({ cause: 'wired fixture' });
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'wireTripped', fixture: terminal(s).id }));
    expect(camera(r.state).hacked).toBe(1);
  });
});

describe('electronic doors (3.1, section 5)', () => {
  it('when locked, block everyone, and no pick or force opens them', () => {
    const s = put(put(TWO_ROOMS('E', ['guard g1 S 8,4']), 'safecracker', 4, 3), 'muscle', 6, 3);
    expect(canEnter(s, DOOR, { type: 'thief', kind: 'safecracker' })).toBe(false);
    expect(passable(s, DOOR, { type: 'guard', id: 'g1' })).toBe(false);
    expect(legalActions(s).filter((a) => a.kind === 'pick' || a.kind === 'force')).toEqual([]);
  });

  it('open while the Hacker holds them, close behind whoever passes, and lock again when she lets go', () => {
    let s = put(put(TWO_ROOMS('E'), 'hacker', 1, 3), 'safecracker', 4, 3);
    s = step(s, override).state;
    expect(canEnter(s, DOOR, { type: 'thief', kind: 'safecracker' })).toBe(true);
    s = step(s, move('safecracker', 'E')).state;
    // A thief in the doorway holds it open for sight, and it never locks on her.
    const seen = playerView(s).fixtures.find((f) => f.kind === 'edoor')!;
    expect(seen).toMatchObject({ resting: true, hacked: 1 });
    expect(doorLocked(seen)).toBe(false);
    s = step(step(s, end).state, end).state;
    expect(edoor(s).hacked).toBe(0);
    expect(passable(s, DOOR, { type: 'thief', kind: 'safecracker' })).toBe(true);
    expect(passable(s, DOOR, { type: 'thief', kind: 'muscle' })).toBe(false);
    s = step(s, move('safecracker', 'E')).state;
    expect(canEnter(s, DOOR, { type: 'thief', kind: 'safecracker' })).toBe(false);
  });

  it('can be peeked through, locked or not, and show the room beyond (Chaya, #98)', () => {
    const s = put(TWO_ROOMS('E', ['guard g1 W 8,3']), 'safecracker', 4, 3);
    const peek: Action = { kind: 'peek', thief: 'safecracker', at: DOOR };
    expect(legalActions(s)).toContainEqual(peek);
    expect(playerView(s).guards).toEqual([]);
    const after = step(s, peek).state;
    expect(playerView(after).guards.map((g) => g.id)).toEqual(['g1']);
    expect(check(after, peek)).toMatch(/already peeked/);
  });

  it('never lock on night staff standing in the doorway (#98 review)', () => {
    let s = put(TWO_ROOMS('U', ['staff m1 maintenance W 5,3']), 'hacker', 1, 3);
    s = step(s, override).state;
    expect(doorLocked(edoor(s))).toBe(true);
    expect(passable(s, DOOR, { type: 'npc', id: 'm1' })).toBe(true);
    expect(passable(s, DOOR, { type: 'thief', kind: 'safecracker' })).toBe(false);
  });

  it('lock an unlocked door against a patrolling guard while held', () => {
    let s = put(TWO_ROOMS('U', ['guard g1 W 8,3 2,3']), 'hacker', 1, 3);
    expect(passable(s, DOOR, { type: 'guard', id: 'g1' })).toBe(true);
    s = step(s, { ...override }).state;
    expect(passable(s, DOOR, { type: 'guard', id: 'g1' })).toBe(false);
    s = run(s, [end, override, end]).state;
    expect(s.guards[0]!.pos).toEqual({ x: 8, y: 3 });
    // Not paid in turn 3: the door unlocks before the guards walk, so the guard walks on in that same phase.
    s = step(s, end).state;
    expect(s.guards[0]!.pos).toEqual({ x: 6, y: 3 });
  });
});

describe('the security room monitors (3.10)', () => {
  const ROOMS = () =>
    setup(
      ['guard g1 W 9,3', 'guard g2 N 9,6'],
      ['=VVV========', '############', '#S...#.....#', '#....#.....#', '#....#.....#', '#....#.....#', '#....#....T#', '############'],
      ['hacker', 'safecracker', 'muscle'],
    );

  it('show every guard while she pays, through the security phase, and none the turn after until she pays again', () => {
    let s = put(ROOMS(), 'hacker', 2, 2);
    expect(playerView(s).guards).toEqual([]);
    s = step(s, { kind: 'monitors', thief: 'hacker' }).state;
    expect(playerView(s).guards.map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(check(s, { kind: 'monitors', thief: 'hacker' })).toMatch(/already watching/);
    s = step(s, end).state;
    expect(playerView(s).guards).toEqual([]);
    expect(playerView(s).lastSeen.map((l) => l.guard)).toEqual(['g1', 'g2']);
    expect(s.footsteps).toEqual([]);
  });

  it('work only from the security room terminal, and stop when she moves', () => {
    let s = put(ROOMS(), 'hacker', 3, 3);
    expect(check(s, { kind: 'monitors', thief: 'hacker' })).toMatch(/not at the security room terminal/);
    s = step(put(s, 'hacker', 1, 3), { kind: 'monitors', thief: 'hacker' }).state;
    s = step(s, move('hacker', 'S')).state;
    expect(playerView(s).guards).toEqual([]);
  });
});

describe('the museum format', () => {
  it('wires a terminal only to cameras and electronic doors, and sets camera facings', () => {
    expect(() => ROOM(['wire 1,2 9,6'])).toThrow(/no device at 9,6/);
    expect(() => ROOM(['wire 2,2 4,2'])).toThrow(/no terminal at 2,2/);
    expect(() => ROOM(['camera 4,3 S'])).toThrow(/no camera at 4,3/);
    expect(() => ROOM(['camera 4,2 S X'])).toThrow(/one or two facings/);
    expect(ROOM().fixtures.find((f) => f.kind === 'terminal')).toMatchObject({ security: false, wired: [{ x: 4, y: 2 }] });
  });
});

/**
 * The test museum's clean win: the Hacker sits at the lobby terminal and
 * loops the camera each turn while the Safecracker walks through the gallery
 * door, opens the case (her whole turn), takes the piece and walks back out.
 */
export const HACKER_WIN =
  'qp1~hacker~HSM~Hmove.pSESS_Hloop.a5-5_Smove.pSSSS_Smove.pSEEE_end_' +
  'Hloop.a5-5_Smove.pSSWW_Smove.pSW_end_' +
  'Hloop.a5-5_Scrack.a4-10_end_' +
  'Hloop.a5-5_Stake_Smove.pNEEE_end_' +
  'Hloop.a5-5_Smove.pNNWW_Smove.pWNNN_end_' +
  'Hloop.a5-5_Smove.pNN';

describe('the Hacker test museum', () => {
  const museum = parseMuseum('hacker', HACKER);
  const play = (actions: Action[]) => run(newState(museum, ['hacker', 'safecracker', 'muscle'], 'hacker'), actions);

  it('watches the gallery door in both facings of the camera', () => {
    let s = newState(museum, ['hacker', 'safecracker', 'muscle'], 'hacker');
    expect(watched(s, { x: 7, y: 7 })).toBe(true);
    s = step(s, end).state;
    expect(camera(s)).toMatchObject({ facing: 'E' });
    expect(watched(s, { x: 7, y: 7 })).toBe(true);
  });

  it('is won as a ghost when the Hacker loops the camera', () => {
    const { state, events } = play(decodeReplay(HACKER_WIN).actions);
    expect(state.status).toBe('won');
    expect(state.alarm).toBeNull();
    expect(events.filter((e) => e.type === 'seen')).toEqual([]);
  });

  it('starts the alarm on the same route without the loop', () => {
    const actions = decodeReplay(HACKER_WIN).actions.filter((a) => a.kind !== 'loop');
    let s = newState(museum, ['hacker', 'safecracker', 'muscle'], 'hacker');
    const seen: string[] = [];
    for (const a of actions) {
      if (s.status !== 'playing' || check(s, a) !== null) break;
      const r = step(s, a);
      s = r.state;
      for (const e of r.events) if (e.type === 'seen') seen.push(e.by);
    }
    expect(seen[0]).toBe(camera(s).id);
    expect(s.alarm).toMatchObject({ cause: 'camera' });
  });
});

/**
 * Laser lines (#100): a wired line switches off end to end while the Hacker
 * holds it. In the laser cut test museum she sits at the lobby terminal and
 * cuts the vault's beam each turn while the Safecracker walks through it.
 */
export const LASER_CUT_WIN =
  'qp1~laser-cut~HSM~Hmove.pSESS_Smove.pSSSS_Smove.pEEES_end_' +
  'Hcut.a9-8_Smove.pSSS_end_' +
  'Hcut.a9-8_Scrack.a7-10_end_' +
  'Hcut.a9-8_Stake_Smove.pNNN_end_' +
  'Smove.pNWWW_Smove.pNNNN';

describe('the Hacker switches off a laser line (#100)', () => {
  const museum = parseMuseum('laser-cut', LASER_CUT);
  const start = () => newState(museum, ['hacker', 'safecracker', 'muscle'], 'laser-cut');
  const beam = (s: State) => s.fixtures.filter((f) => f.kind === 'laser');
  const cut: Action = { kind: 'cut', thief: 'hacker', at: { x: 9, y: 8 } };
  const BEAM = { x: 7, y: 8 };
  const sc = { type: 'thief', kind: 'safecracker' } as const;
  /** Hacker at the terminal, the Safecracker just above the beam. */
  const ready = () => put(put(start(), 'hacker', 4, 4), 'safecracker', 7, 7);

  it('switches off every tile of the line, though only one tile is wired, for 1 AP every turn', () => {
    let s = ready();
    expect(canEnter(s, BEAM, sc)).toBe(false);
    expect(actionChoices(s, 'hacker').find((c) => c.kind === 'cut')).toMatchObject({ cost: 1, perTurn: true, actions: [{ action: cut }] });
    s = step(s, cut).state;
    expect(beam(s).every((f) => f.kind === 'laser' && laserCut(f) && f.hacked === 1)).toBe(true);
    expect(canEnter(s, BEAM, sc)).toBe(true);
    expect(check(s, cut)).toMatch(/already held this turn/);
  });

  it('holds through the security phase, then comes back end to end unless she pays again, while the cycle runs on', () => {
    let s = step(ready(), cut).state;
    const left = (beam(s)[0] as { left: number }).left;
    s = step(s, end).state;
    expect(beam(s).every((f) => f.kind === 'laser' && laserCut(f))).toBe(true);
    expect((beam(s)[0] as { left: number }).left).toBe(left - 1);
    // Standing in the beam when it comes back trips the alarm.
    s = step(s, move('safecracker', 'S')).state;
    const r = step(s, end);
    expect(beam(r.state).every((f) => f.kind === 'laser' && !laserCut(f))).toBe(true);
    expect(r.state.alarm).toMatchObject({ cause: 'laser' });
  });

  it('trips the alarm when a cut lapses under a thief who is not acrobatic, but not under the Acrobat', () => {
    const lapseUnder = (crew: string[], kind: string) => {
      let s = put(newState(museum, crew, 'laser-cut'), 'hacker', 4, 4);
      s = step(s, cut).state;
      s = put(s, kind, BEAM.x, BEAM.y);
      s = step(s, end).state;
      expect(s.alarm).toBeNull();
      return step(s, end).state;
    };
    expect(lapseUnder(['hacker', 'safecracker', 'muscle'], 'safecracker').alarm).toMatchObject({ cause: 'laser' });
    const acrobat = lapseUnder(['hacker', 'acrobat', 'muscle'], 'acrobat');
    expect(beam(acrobat).every((f) => f.kind === 'laser' && !laserCut(f))).toBe(true);
    expect(acrobat.alarm).toBeNull();
  });

  it('comes back the moment she moves away from the terminal', () => {
    let s = step(ready(), cut).state;
    s = step(s, move('hacker', 'E')).state;
    expect(beam(s).every((f) => f.kind === 'laser' && !laserCut(f) && f.hacked === 0)).toBe(true);
    expect(canEnter(s, BEAM, sc)).toBe(false);
  });

  it('is won as a ghost through the cut beam, and the same route without the cut is refused at the beam', () => {
    const { state, events } = run(start(), decodeReplay(LASER_CUT_WIN).actions);
    expect(state.status).toBe('won');
    expect(state.alarm).toBeNull();
    expect(events.filter((e) => e.type === 'seen')).toEqual([]);
    let s = start();
    for (const a of decodeReplay(LASER_CUT_WIN).actions.filter((a) => a.kind !== 'cut')) {
      if (check(s, a) !== null) {
        expect(a).toMatchObject({ kind: 'move', thief: 'safecracker', path: ['S', 'S', 'S'] });
        expect(check(s, a)).toMatch(/cannot enter 7,8/);
        return;
      }
      s = step(s, a).state;
    }
    throw new Error('the route without the cut was never refused');
  });
});
