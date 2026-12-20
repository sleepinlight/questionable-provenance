// Issue #6: sightings (3.3), evidence (3.5), the alarm, hunting, arrests and
// the police (3.6), winning and losing (3.7), the hand-off and the Forger
// (3.8, section 4), the night clock and travel orders (3.2), and what the
// player knows (3.10). A test camera registered below stands in for the
// Hacker issue's cameras; Vitest keeps it inside this file.

import { describe, expect, it } from 'vitest';
import { nightClock, policeCountdown } from './alarm.ts';
import { DELTA } from './grid.ts';
import { fixture, register } from './registry.ts';
import { check, step } from './step.ts';
import { end, move, put, run, setup } from './test-helpers.ts';
import { travel } from './travel.ts';
import { CAMERA_SIGHT } from './tuning.ts';
import type { Dir, Point, State } from './types.ts';
import { nextTurn, playerView, visibleWatched } from './view.ts';
import { allWatches, visibleCone } from './world.ts';

declare module './types.ts' {
  interface FixtureKinds {
    testcam: { facing: Dir };
    testchime: Record<string, never>;
    testwire: Record<string, never>;
    testcover: Record<string, never>;
  }
  interface AlarmCauses {
    tripwire: true;
  }
}

// A fixed camera, map character K facing east. It blocks moves like furniture.
register({
  id: 'zz-test-camera',
  fixtures: [fixture({ kind: 'testcam', glyphs: { K: () => ({ facing: 'E' as Dir }) }, glyph: () => 'K', name: () => 'test camera', blocksMove: () => true })],
  watches: (state) =>
    state.fixtures.flatMap((f) => (f.kind === 'testcam' ? [{ by: f.id, tiles: visibleCone(state, f.pos, f.facing, CAMERA_SIGHT) }] : [])),
});

// A chime, map character J, that makes a small noise every security phase: a noise source that is not the crew.
register({
  id: 'zz-test-chime',
  fixtures: [fixture({ kind: 'testchime', glyphs: { J: () => ({}) }, glyph: () => 'J', name: () => 'chime', blocksMove: () => true })],
  securityPhase(ctx) {
    for (const f of ctx.state.fixtures) if (f.kind === 'testchime') ctx.noise({ at: { ...f.pos }, radius: 1, cause: 'chime' });
  },
});

/** An 11 by 6 room under a strip of street. The target's case is at 11,7. */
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

/** Two rooms joined by a door at 6,4; the case is at 11,6. */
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

const guard = (state: State, id = 'g1') => state.guards.find((g) => g.id === id)!;
const types = (events: { type: string }[]) => events.map((e) => e.type);
const at = (x: number, y: number): Point => ({ x, y });
const crack = { kind: 'crack', thief: 'safecracker', at: at(11, 7) } as const;
const take = (thief: string) => ({ kind: 'take', thief });

/** Start the alarm with a close look: the Safecracker steps into view 1 tile from guard g1 facing east at 2,4. */
function alarmed(header: string[] = ['guard g1 E 2,4']): State {
  const s = put(setup(header, OPEN), 'safecracker', 3, 6);
  const r = step(s, move('safecracker', 'N'));
  expect(r.state.alarm?.cause).toBe('close look');
  return r.state;
}

// A tripwire, map character W, that anyone can walk onto: a new alarm trigger added as one registered entry.
register({
  id: 'zz-test-tripwire',
  fixtures: [fixture({ kind: 'testwire', glyphs: { W: () => ({}) }, glyph: () => 'W', name: () => 'wire' })],
  alarmTrigger(state) {
    const wire = state.fixtures.find((f) => f.kind === 'testwire' && state.crew.some((t) => t.pos.x === f.pos.x && t.pos.y === f.pos.y));
    return wire ? { cause: 'tripwire', by: null, at: { ...wire.pos } } : null;
  },
});

// Cover, map character Y: anyone may stand on it, and nobody sees whoever does.
register({
  id: 'zz-test-cover',
  fixtures: [fixture({ kind: 'testcover', glyphs: { Y: () => ({}) }, glyph: () => 'Y', name: () => 'cover', covers: () => true })],
});

describe('cover (one line-of-sight rule for every viewer)', () => {
  it('a fixture with a covers hook hides whoever stands on it from guards and from the crew', () => {
    const grid = [...OPEN];
    grid[4] = '#....Y......#';
    // A thief on the cover tile, 3 tiles in front of a guard: no sighting.
    const hidden = put(setup(['guard g1 E 2,4'], grid), 'safecracker', 5, 3);
    const r = step(hidden, move('safecracker', 'S'));
    expect(r.state.crew[1]!.pos).toEqual(at(5, 4));
    expect(r.events.map((e) => e.type)).toEqual(['moved']);
    // Without cover the same step is a glimpse.
    const open = put(setup(['guard g1 E 2,4'], OPEN), 'safecracker', 5, 3);
    expect(step(open, move('safecracker', 'S')).events.map((e) => e.type)).toContain('glimpsed');
    // A guard posted on the cover tile, facing away, is hidden from a thief who would otherwise see it.
    const crew = put(setup(['guard g1 E 5,4'], grid), 'safecracker', 2, 4);
    expect(playerView(crew).guards).toEqual([]);
    expect(playerView(put(setup(['guard g1 E 5,4'], OPEN), 'safecracker', 2, 4)).guards.map((g) => g.id)).toEqual(['g1']);
  });
});

describe('alarm triggers (3.6)', () => {
  it('a mechanic adds a trigger with one alarmTrigger hook, and it starts the alarm through the same flow and event', () => {
    const grid = [...OPEN];
    grid[4] = '#....W......#';
    const s = put(setup(['guard g1 N 10,7'], grid), 'safecracker', 3, 4);
    const r = step(s, move('safecracker', 'EEE'));
    expect(r.events.filter((e) => e.type === 'alarm')).toEqual([{ type: 'alarm', cause: 'tripwire', by: null, at: at(5, 4) }]);
    expect(r.state.crew[1]!.pos).toEqual(at(6, 4)); // the walk goes on; the alarm does not stop a thief
    expect(guard(r.state)).toMatchObject({ mode: 'hunt', investigate: at(11, 7) }); // no thief seen: sweep to the target
  });
});

describe('gallery doors (3.6, #50)', () => {
  /** Two rooms joined by a gallery door at 6,4 and a plain door at 6,2. */
  const GALLERY = DOORS('G').map((row, y) => (y === 2 ? '#.....+.....#' : row));
  const doorAt = (s: State, x: number, y: number) => s.fixtures.find((f) => f.kind === 'door' && f.pos.x === x && f.pos.y === y);
  const flung = (events: { type: string }[]) => events.filter((e) => e.type === 'doorFlung');

  /** Each trigger in the list, ending with the alarm on and the doors as they were. */
  const triggers: [string, () => State][] = [
    ['a close look', () => {
      const s = put(setup(['guard g1 E 2,4'], GALLERY), 'safecracker', 3, 6);
      return step(s, move('safecracker', 'N')).state;
    }],
    ['evidence seen', () => {
      // g1 faces east along row 3 and sees g2 lying there as soon as anyone takes a step.
      const s = put(setup(['guard g1 E 1,3', 'guard g2 N 4,3'], GALLERY), 'safecracker', 9, 6);
      guard(s, 'g2').subdued = true;
      return step(s, move('safecracker', 'W')).state;
    }],
    ['the night clock', () => {
      const s = setup(['guard g1 N 9,6'], GALLERY);
      s.clock = 1;
      return step(s, end).state;
    }],
    ['a trigger registered from a test file', () => {
      const s = put(setup(['guard g1 N 9,6'], GALLERY.map((row, y) => (y === 5 ? '#..W..#.....#' : row))), 'safecracker', 2, 5);
      return step(s, move('safecracker', 'E')).state;
    }],
  ];

  for (const [name, start] of triggers) {
    it(`open in the security phase after ${name} starts the alarm, and only gallery doors open`, () => {
      const s = start();
      expect(s.alarm).not.toBeNull();
      expect(doorAt(s, 6, 4)).toMatchObject({ gallery: true, open: false });
      const r = step(s, end);
      expect(flung(r.events)).toEqual([{ type: 'doorFlung', at: at(6, 4) }]);
      expect(doorAt(r.state, 6, 4)).toMatchObject({ open: true });
      expect(doorAt(r.state, 6, 2)).toMatchObject({ gallery: false, open: false });
    });
  }

  it('stay shut before the alarm, then stay open with nobody in them and stop blocking sight', () => {
    // g1 stands in the right room facing west at its post, the doorway between it and the left room.
    let s = setup(['guard g1 W 9,4'], GALLERY);
    for (let i = 0; i < 3; i++) s = step(s, end).state;
    expect(doorAt(s, 6, 4)).toMatchObject({ open: false });
    expect(allWatches(s).flatMap((w) => w.tiles)).not.toContainEqual(at(5, 4));
    s.alarm = { police: 9, cause: 'night clock' };
    guard(s).subdued = true; // keep it standing still: subdued guards neither hunt nor watch
    s = run(s, [end, end]).state;
    guard(s).subdued = false;
    expect(doorAt(s, 6, 4)).toMatchObject({ open: true });
    expect(s.guards.some((g) => g.pos.x === 6 && g.pos.y === 4) || s.crew.some((t) => t.pos.x === 6 && t.pos.y === 4)).toBe(false);
    expect(allWatches(s).flatMap((w) => w.tiles)).toContainEqual(at(5, 4));
  });

  it('are flung open once: a thief who closes one after the alarm keeps it closed', () => {
    let s = put(setup(['guard g1 N 9,6'], GALLERY), 'muscle', 5, 4);
    s.alarm = { police: 9, cause: 'night clock' };
    guard(s).subdued = true;
    s = step(s, end).state;
    expect(doorAt(s, 6, 4)).toMatchObject({ open: true, flung: true });
    s = step(s, { kind: 'close', thief: 'muscle', at: at(6, 4) }).state;
    const r = step(s, end);
    expect(flung(r.events)).toEqual([]);
    expect(doorAt(r.state, 6, 4)).toMatchObject({ open: false });
  });

  it('show in the next-turn forecast as soon as the alarm is on, before they open', () => {
    // A camera in the left room looks east down row 4, through the gallery door into the right room.
    const s = put(setup([], GALLERY.map((row, y) => (y === 4 ? '#K....G.....#' : row))), 'safecracker', 3, 6);
    expect(nextTurn(s).watched).not.toContainEqual(at(7, 4));
    s.alarm = { police: 9, cause: 'night clock' };
    expect(doorAt(s, 6, 4)).toMatchObject({ open: false });
    expect(nextTurn(s).watched).toContainEqual(at(7, 4));
  });
});

describe('sightings (3.3)', () => {
  it('a guard within 2 tiles gets a close look, and the alarm starts', () => {
    // Guard facing south at 6,2. 4,4 is 2 ahead and 2 aside.
    const s = put(setup(['guard g1 S 6,2'], OPEN), 'safecracker', 3, 4);
    const r = step(s, move('safecracker', 'E'));
    expect(types(r.events)).toEqual(['moved', 'seen', 'alarm']);
    expect(r.events.at(-1)).toEqual({ type: 'alarm', cause: 'close look', by: 'g1', at: at(4, 4) });
    expect(guard(r.state)).toMatchObject({ mode: 'hunt', investigate: at(4, 4) });
    expect(r.state.alarm).toEqual({ police: policeCountdown(s.map), cause: 'close look' });
  });

  it('a guard 3 to 5 tiles away glimpses: it turns suspicious and heads for the spot, with no alarm', () => {
    // 3,5 is 3 ahead and 3 aside: 3 tiles away.
    const s = put(setup(['guard g1 S 6,2'], OPEN), 'safecracker', 2, 5);
    const r = step(s, move('safecracker', 'E'));
    expect(types(r.events)).toEqual(['moved', 'seen', 'glimpsed', 'guardAlerted']);
    expect(r.state.alarm).toBeNull();
    expect(guard(r.state)).toMatchObject({ mode: 'investigate', investigate: at(3, 5), doubted: true });
    expect(playerView(r.state).guards[0]).toMatchObject({ mode: 'investigate', investigate: at(3, 5) });
  });

  it('a glimpsed guard walks to the spot, looks around for one turn and returns to its post', () => {
    let s = put(setup(['guard g1 S 6,2'], OPEN), 'safecracker', 2, 5);
    s = step(s, move('safecracker', 'E')).state;
    put(s, 'safecracker', 2, 0); // back in the van
    s = run(s, [end, end, end]).state; // 6 tiles at 2 a turn
    expect(guard(s)).toMatchObject({ pos: at(3, 5), mode: 'look' });
    s = step(s, end).state;
    expect(guard(s)).toMatchObject({ mode: 'patrol', investigate: null, doubted: true });
    expect(s.alarm).toBeNull();
  });

  it('a thief walking through a cone is one sighting while in view, and comes to a close look within 2 tiles', () => {
    const s = put(setup(['guard g1 E 2,4'], OPEN), 'safecracker', 8, 4);
    // 7,4 is 5 away, then 6,4 and 5,4: one glimpse.
    const r = step(s, move('safecracker', 'WWW'));
    expect(types(r.events)).toEqual(['moved', 'seen', 'glimpsed', 'guardAlerted']);
    expect(r.state.alarm).toBeNull();
    // Still in view, one step closer is 2 away.
    expect(step(r.state, move('safecracker', 'W')).state.alarm?.cause).toBe('close look');
  });

  it('gives the benefit of the doubt once per guard: a later sighting starts the alarm', () => {
    let s = put(setup(['guard g1 E 2,4', 'guard g2 S 11,2'], OPEN), 'safecracker', 8, 4);
    s = step(s, move('safecracker', 'W')).state; // into view at 7,4, 5 tiles from g1: a glimpse
    expect(guard(s).doubted).toBe(true);
    s = step(s, move('safecracker', 'E')).state; // out of view again
    expect(s.inView).toEqual([]);
    // g1 walks toward 7,4 and sees her again, 5 tiles off: no second benefit of the doubt.
    const r = step(s, end);
    expect(r.events).toContainEqual({ type: 'alarm', cause: 'second sighting', by: 'g1', at: at(8, 4) });
    expect(guard(r.state, 'g2').doubted).toBe(false);
  });

  describe('surprise cuts both ways (#218)', () => {
    // Guard g1 holds a post at 8,4 facing west, behind the closed door at 6,4: the crew cannot see it.
    const behindDoor = () => put(setup(['guard g1 W 8,4'], DOORS('+')), 'safecracker', 5, 4);
    const door = { kind: 'peek', thief: 'safecracker', at: at(6, 4) } as const;

    it('stepping through a door up close to a guard the crew could not see is a glimpse, and the thief gets a turn to leave', () => {
      const r = step(behindDoor(), move('safecracker', 'E'));
      expect(types(r.events)).toEqual(['moved', 'seen', 'glimpsed', 'guardAlerted']);
      expect(r.state.alarm).toBeNull();
      expect(guard(r.state)).toMatchObject({ mode: 'investigate', investigate: at(6, 4), doubted: true, startled: true });
      // Still within 2 tiles on her first step back, out of its cone after the second: no close look.
      const away = step(r.state, move('safecracker', 'WNN'));
      expect(away.state.alarm).toBeNull();
      // The guard comes to the doorway to look, and she is gone.
      const looked = step(away.state, end).state;
      expect(looked.alarm).toBeNull();
      expect(guard(looked)).toMatchObject({ pos: at(6, 4), mode: 'look', startled: false });
    });

    it('a thief still within reach when the startled guard next moves gets the close look', () => {
      const r = run(behindDoor(), [move('safecracker', 'E'), end]);
      expect(r.events).toContainEqual({ type: 'alarm', cause: 'close look', by: 'g1', at: at(6, 4) });
    });

    it('a guard the crew could see a moment before still takes a close look', () => {
      const r = run(behindDoor(), [door, move('safecracker', 'E')]);
      expect(r.state.alarm?.cause).toBe('close look');
    });

    it('a guard that already gave the benefit of the doubt starts the alarm', () => {
      const s = behindDoor();
      guard(s).doubted = true;
      expect(step(s, move('safecracker', 'E')).state.alarm?.cause).toBe('second sighting');
    });

    it('a guard coming through a door up close is a glimpse too, in the security phase', () => {
      // g1 patrols west along row 4 from 9,4 and comes through the door on its second phase; the Safecracker waits at 4,3.
      let s = put(setup(['guard g1 W 9,4 3,4'], DOORS('+')), 'safecracker', 4, 3);
      s = step(s, end).state;
      expect(guard(s).pos).toEqual(at(7, 4));
      const r = step(s, end);
      expect(r.events).toContainEqual({ type: 'glimpsed', thief: 'safecracker', by: 'g1', at: at(4, 3) });
      expect(r.state.alarm).toBeNull();
      expect(guard(r.state)).toMatchObject({ pos: at(5, 4), startled: true });
    });
  });

  it('a camera sends the nearest guard to investigate, using up its glimpse; the next camera sighting starts the alarm', () => {
    const grid = [...OPEN];
    grid[2] = '#K..........#';
    // Both guards face the south wall and see nobody; g1 is nearer the camera's view.
    let s = put(setup(['guard g1 S 4,7', 'guard g2 S 10,7'], grid), 'safecracker', 3, 5);
    // 3,4 is in the camera's cone, 2 tiles off: cameras never take a close look.
    let r = step(s, move('safecracker', 'N'));
    expect(types(r.events)).toEqual(['moved', 'seen', 'guardAlerted']);
    expect(r.state.alarm).toBeNull();
    expect(guard(r.state, 'g1')).toMatchObject({ mode: 'investigate', investigate: at(3, 4), doubted: true });
    expect(guard(r.state, 'g2').doubted).toBe(false);
    expect(playerView(r.state).watched).toContainEqual(at(6, 2)); // the camera is on the plan, so its cone shows
    s = step(r.state, move('safecracker', 'S')).state;
    s.crew[1]!.ap = 1;
    r = step(s, move('safecracker', 'N'));
    expect(r.events.at(-1)).toEqual({ type: 'alarm', cause: 'camera', by: 'testcam-1-2', at: at(3, 4) });
  });
});

describe('evidence (3.5)', () => {
  /**
   * The Safecracker works behind g1 at its post at 11,2 while it faces north
   * (set by hand); at the next security phase it turns back south to its post
   * facing and looks down the room.
   */
  function behindGuard(crew = ['muscle', 'safecracker', 'forger'], extra: string[] = []): State {
    const s = setup(['guard g1 S 11,2', ...extra], OPEN, crew);
    guard(s).facing = 'N';
    s.inView = [];
    return s;
  }

  it('an empty case starts the alarm when a guard sees it', () => {
    // The Safecracker's crack takes her whole turn (#86), so the Muscle lifts the piece.
    let s = put(put(behindGuard(), 'safecracker', 10, 7), 'muscle', 11, 6);
    s = run(s, [crack, take('muscle'), end]).state; // not yet: the guard turns south at the end
    expect(s.alarm).toMatchObject({ cause: 'evidence' });
  });

  it('an open case with the target still in it is not evidence', () => {
    let s = put(put(behindGuard(), 'safecracker', 10, 7), 'muscle', 2, 2);
    // The crack takes the Safecracker's whole turn (#86); she is moved off by hand.
    s = put(run(s, [crack]).state, 'safecracker', 6, 7);
    s = step(s, end).state;
    expect(guard(s).facing).toBe('S');
    expect(s.alarm).toBeNull();
  });

  it('a smashed case is evidence', () => {
    let s = put(put(behindGuard(), 'muscle', 10, 7), 'safecracker', 2, 2);
    s = run(s, [{ kind: 'smash', thief: 'muscle', at: at(11, 7) }, move('muscle', 'WWW'), end]).state;
    expect(s.alarm).toMatchObject({ cause: 'evidence' });
  });

  it("the Forger's fake hides the empty case for the rest of the heist", () => {
    // The Forger stays by the case, only glimpsed when g1 turns, which is no alarm.
    let s = put(put(behindGuard(['forger', 'safecracker', 'muscle']), 'safecracker', 10, 7), 'forger', 11, 6);
    s = run(s, [crack, { kind: 'swap', thief: 'forger' }]).state;
    s = step(put(s, 'safecracker', 2, 0), end).state;
    expect(s.target.holder).toBe('forger');
    expect(s.alarm).toBeNull();
    expect(guard(s).facing).toBe('S');
  });

  it('an unconscious guard is evidence; a picked lock is not', () => {
    // g2 faces east at 6,7; the Muscle comes from behind it.
    let s = put(put(behindGuard(['muscle', 'safecracker', 'forger'], ['guard g2 E 6,7']), 'muscle', 5, 7), 'safecracker', 2, 2);
    s = step(s, { kind: 'subdue', thief: 'muscle', at: at(6, 7) }).state;
    expect(s.alarm).toBeNull();
    s = step(s, end).state; // g1 turns south and sees the body 5 rows down
    expect(s.alarm).toMatchObject({ cause: 'evidence' });
  });

  it('a forced door is evidence when seen, a picked door is not', () => {
    // g1 faces east down row 4 at 1,4 and sees the door tile 5 ahead.
    const forced = put(setup(['guard g1 E 1,4'], DOORS('L')), 'muscle', 7, 4);
    const r = step(forced, { kind: 'force', thief: 'muscle', at: at(6, 4) });
    expect(r.events.find((e) => e.type === 'alarm')).toEqual({ type: 'alarm', cause: 'evidence', by: 'g1', at: at(6, 4) });
    const picked = put(setup(['guard g1 E 1,4'], DOORS('L')), 'safecracker', 7, 4);
    expect(step(picked, { kind: 'pick', thief: 'safecracker', at: at(6, 4) }).state.alarm).toBeNull();
  });

  it('a body hidden in the van is not evidence; the same body on the street is', () => {
    const STREET = ['===========', '=VVV=======', '===========', '#####T#####'];
    // g2 faces west along row 1 toward the van's side; g1 lies subdued where the Muscle left it.
    const body = (x: number) => {
      const s = put(setup(['guard g1 N 9,0', 'guard g2 W 7,1'], STREET), 'muscle', 9, 2);
      Object.assign(guard(s), { pos: at(x, 1), subdued: true });
      return step(s, move('muscle', 'E')).state;
    };
    expect(body(3).alarm).toBeNull(); // in the van
    // A thief beside the van sees the body there, but it is not shown as evidence either.
    const beside = put(setup(['guard g1 N 9,0'], STREET), 'muscle', 4, 1);
    Object.assign(guard(beside), { pos: at(3, 1), subdued: true });
    expect(playerView(beside).evidence).toEqual([]);
    expect(body(4).alarm).toMatchObject({ cause: 'evidence' }); // on the street beside it
  });
});

describe('the alarm, hunting and arrests (3.6, 3.7)', () => {
  it('hunting guards move 4 tiles toward the last sighting', () => {
    let s = alarmed(['guard g1 E 2,4', 'guard g2 W 11,2']);
    expect(guard(s, 'g2')).toMatchObject({ mode: 'hunt', investigate: at(3, 5) });
    put(s, 'safecracker', 1, 0);
    s = step(s, end).state;
    const g2 = guard(s, 'g2');
    expect(Math.abs(g2.pos.x - 11) + Math.abs(g2.pos.y - 2)).toBe(4);
    expect(Math.abs(g2.pos.x - 3) + Math.abs(g2.pos.y - 5)).toBe(11 - 4);
  });

  it('a hunting guard that ends a step next to a thief it sees arrests them; the holder arrested loses the heist', () => {
    const s = alarmed();
    s.target = { at: null, holder: 'safecracker' };
    // g1 hunts from 2,4 toward her at 3,5: it steps to 3,4, finds her in the way, faces her and arrests.
    const r = step(s, end);
    expect(r.events).toContainEqual({ type: 'arrested', thief: 'safecracker', by: 'g1', at: at(3, 5) });
    expect(r.state.status).toBe('lost');
    expect(r.events.at(-1)).toEqual({ type: 'lost', reason: 'arrested' });
    expect(r.state.arrested).toEqual(['safecracker']);
  });

  it('arrests only a thief the guard can see, and never in the van', () => {
    // g1 hunts west along a street row from x 6 to x 4 and stops there facing west.
    const STREET = ['===========', '=VVV=======', '===========', '#####T#####'];
    const hunt = (row: number, x: number, y: number) => {
      const s = put(setup([`guard g1 W 6,${row}`], STREET), 'muscle', x, y);
      s.alarm = { police: 9, cause: 'night clock' };
      Object.assign(guard(s), { mode: 'hunt', investigate: at(4, row) });
      return step(s, end).state.arrested;
    };
    expect(hunt(2, 3, 2)).toEqual(['muscle']); // ahead of it
    expect(hunt(2, 4, 1)).toEqual([]); // beside it, outside its cone
    expect(hunt(1, 3, 1)).toEqual([]); // ahead of it, but in the van
  });

  it('a hunting guard with nowhere to go still arrests a thief it sees next to it', () => {
    // The guard and the Muscle share a sealed pocket; the target is out of reach.
    const s = put(setup(['guard g1 E 1,2'], ['=VVV======', '##########', '#..#....T#', '##########']), 'muscle', 2, 2);
    s.alarm = { police: 9, cause: 'night clock' };
    Object.assign(guard(s), { mode: 'hunt', investigate: at(8, 2) });
    const r = step(s, end);
    expect(r.events).toContainEqual({ type: 'arrested', thief: 'muscle', by: 'g1', at: at(2, 2) });
  });

  it('a knock lures hunting guards: they keep hunting but head for the noise', () => {
    const s = put(setup(['guard g1 W 9,4'], OPEN), 'safecracker', 6, 6);
    s.alarm = { police: 9, cause: 'night clock' };
    Object.assign(guard(s), { mode: 'hunt', investigate: at(11, 7) });
    const r = step(s, { kind: 'knock', thief: 'safecracker' });
    expect(r.events).toContainEqual({ type: 'guardAlerted', guard: 'g1', toward: at(6, 6) });
    expect(guard(r.state)).toMatchObject({ mode: 'hunt', investigate: at(6, 6) });
  });

  it('an arrested thief without the target leaves the board and the heist goes on', () => {
    const s = setup(['guard g1 W 6,4'], OPEN);
    s.alarm = { police: 9, cause: 'night clock' };
    Object.assign(guard(s), { mode: 'hunt', investigate: at(3, 4) });
    put(s, 'muscle', 4, 4);
    const r = step(s, end);
    expect(r.events).toContainEqual({ type: 'arrested', thief: 'muscle', by: 'g1', at: at(4, 4) });
    expect(r.state.crew.map((t) => t.kind)).toEqual(['safecracker', 'forger']);
    expect(r.state.status).toBe('playing');
    expect(check(r.state, move('muscle', 'N'))).toMatch(/not in the crew/);
  });

  it('the police arrive after the countdown and arrest everyone not in the van, losing the heist', () => {
    let s = alarmed();
    guard(s).subdued = true; // nobody hunts, so only the police can arrest
    put(put(s, 'muscle', 1, 0), 'safecracker', 11, 6);
    const turns = s.alarm!.police;
    for (let i = 1; i < turns; i++) {
      s = step(s, end).state;
      expect(s.alarm!.police).toBe(turns - i);
    }
    const r = step(s, end);
    expect(types(r.events).slice(-3)).toEqual(['police', 'arrested', 'lost']);
    expect(r.state.arrested).toEqual(['safecracker']);
    expect(r.state.crew.map((t) => t.kind)).toEqual(['muscle', 'forger']);
    expect(r.events.at(-1)).toEqual({ type: 'lost', reason: 'police' });
  });

  it('is won when the holder reaches the van with the alarm running', () => {
    const yard = ['=VVV====', ',,,,,,,,', ',,,,,,T,'];
    // The crack takes the Safecracker's whole turn (#86), so the Muscle takes the piece.
    let s = put(put(setup(['guard g1 W 7,1'], yard), 'safecracker', 5, 2), 'muscle', 7, 2);
    s = run(s, [{ kind: 'crack', thief: 'safecracker', at: at(6, 2) }, take('muscle')]).state;
    expect(s.alarm?.cause).toBe('close look');
    put(s, 'muscle', 3, 1);
    expect(step(s, move('muscle', 'N')).state.status).toBe('won');
  });
});

describe('the night clock (3.2)', () => {
  it('runs from a size-scaled count, and starts the alarm at zero; guards then sweep to the target', () => {
    let s = setup(['guard g1 W 6,4'], OPEN);
    expect(s.clock).toBe(nightClock(s.map));
    expect(nightClock({ ...s.map, width: 40, height: 28 })).toBe(30);
    expect(policeCountdown({ ...s.map, width: 40, height: 28 })).toBe(10);
    // A museum may set its own count, as a saved generated museum's difficulty does.
    expect(setup(['clock 23'], OPEN).clock).toBe(23);
    const start = s.clock;
    for (let i = 1; i < start; i++) s = step(s, end).state;
    expect(s.clock).toBe(1);
    expect(s.alarm).toBeNull();
    const r = step(s, end);
    expect(r.state.clock).toBe(0);
    expect(r.events).toContainEqual({ type: 'alarm', cause: 'night clock', by: null, at: null });
    expect(guard(r.state)).toMatchObject({ mode: 'hunt', investigate: at(11, 7) });
  });
});

describe('hand-off (3.8) and the Forger (section 4)', () => {
  it('hands the target to an adjacent thief for 1 AP, even while carrying', () => {
    let s = put(put(setup([], OPEN), 'safecracker', 10, 7), 'muscle', 10, 6);
    s = run(s, [crack, end, take('safecracker')]).state;
    expect(check(s, { kind: 'hand', thief: 'muscle', at: at(10, 7) })).toMatch(/not holding/);
    s.crew[1]!.ap = 1;
    const r = step(s, { kind: 'hand', thief: 'safecracker', at: at(10, 6) });
    expect(r.state.target.holder).toBe('muscle');
    expect(r.state.crew[1]!.ap).toBe(0);
    expect(check(put(r.state, 'safecracker', 8, 7), { kind: 'hand', thief: 'muscle', at: at(8, 7) })).toMatch(/not holding|not next/);
  });

  it('wins when handed to a thief in the van', () => {
    const yard = ['=VVV====', ',,,,,,,,', ',,,,,,T,'];
    let s = put(setup([], yard), 'safecracker', 5, 2);
    s = run(s, [{ kind: 'crack', thief: 'safecracker', at: at(6, 2) }, end, take('safecracker'), end]).state;
    put(put(s, 'safecracker', 3, 1), 'muscle', 3, 0);
    const r = step(s, { kind: 'hand', thief: 'safecracker', at: at(3, 0) });
    expect(r.state.status).toBe('won');
    expect(r.events.at(-1)).toEqual({ type: 'won', thief: 'muscle' });
  });

  it('swaps for a whole turn, opening a closed case quietly herself, and only the Forger', () => {
    const s = put(put(setup(['guard g1 N 2,7'], OPEN, ['forger', 'safecracker', 'muscle']), 'forger', 11, 6), 'safecracker', 10, 7);
    expect(check(s, { kind: 'swap', thief: 'safecracker' })).toMatch(/Safecracker cannot swap/);
    expect(check(step(s, { kind: 'knock', thief: 'forger' }).state, { kind: 'swap', thief: 'forger' })).toMatch(/needs 2 AP/);
    const r = step(s, { kind: 'swap', thief: 'forger' });
    expect(r.events.map((e) => e.type)).toEqual(['swapped']); // no noise
    expect(r.state.crew[0]!.ap).toBe(0);
    expect(r.state.target).toEqual({ at: null, holder: 'forger' });
    expect(r.state.fixtures.find((f) => f.kind === 'case')).toMatchObject({ open: true, fake: true });
  });
});

describe('what the player knows (3.10)', () => {
  it('shows guards only while a thief sees them, then a marker where each was last seen', () => {
    let s = setup(['guard g1 E 2,4 9,4'], DOORS('+'));
    expect(playerView(s).guards).toEqual([]); // the crew is in the van, behind the wall
    s = step(put(s, 'safecracker', 1, 2), move('safecracker', 'S')).state; // behind g1, which faces east
    expect(playerView(s).guards.map((g) => g.id)).toEqual(['g1']);
    // g1 walks east: 4,4, the doorway at 6,4, then into the right room, leaving the door open behind it.
    s = run(s, [end, end]).state;
    expect(playerView(s).guards.map((g) => g.pos)).toEqual([at(6, 4)]);
    s = step(s, end).state;
    expect(playerView(s).guards.map((g) => g.pos)).toEqual([at(8, 4)]); // still seen through the open door
    // The Muscle, behind g1 at the doorway, closes it and g1 drops out of sight.
    s = step(put(s, 'muscle', 5, 4), { kind: 'close', thief: 'muscle', at: at(6, 4) }).state;
    const v = playerView(s);
    expect(v.guards).toEqual([]);
    expect(v.lastSeen).toEqual([{ guard: 'g1', pos: at(8, 4) }]);
  });

  it('leaves a footstep ripple for a guard the crew cannot see who moved within 8 tiles, fading after the next player phase', () => {
    let s = put(setup(['guard g1 S 9,2 9,6'], DOORS('+')), 'safecracker', 2, 4);
    expect(playerView(s).guards).toEqual([]);
    s = step(s, end).state;
    expect(playerView(s).footsteps).toEqual([at(9, 4)]);
    expect(playerView(s).guards).toEqual([]);
    s = step(s, end).state; // it moves again: a new ripple replaces the old
    expect(playerView(s).footsteps).toEqual([at(9, 6)]);
    // From 1,2 the guard stops just over 8 tiles away: no ripple. The Forger waits on the Muscle's van tile.
    const far = put(put(setup(['guard g1 S 9,2 9,6'], DOORS('+')), 'safecracker', 1, 2), 'forger', 1, 0);
    expect(playerView(step(far, end).state).footsteps).toEqual([]);
  });

  it('surveys a room once a thief sees into it, and keeps off-plan fixtures hidden until then', () => {
    let s = setup(['offplan 6,4'], DOORS('L'));
    expect(playerView(s).surveyed).toEqual([]);
    expect(playerView(s).fixtures.map((f) => f.kind)).toEqual(['case']);
    s = put(s, 'muscle', 1, 2);
    s = step(s, move('muscle', 'S')).state;
    const v = playerView(s);
    expect(v.fixtures.map((f) => f.kind).sort()).toEqual(['case', 'door']);
  });

  it('peeks through a closed door for 1 AP: the room behind it is scoped out for good, its guard included, and the thief stays unseen', () => {
    const header = ['room a Left', 'room b Right', 'guard g1 W 9,4'];
    const grid = DOORS('+').map((row, y) => (y >= 2 && y <= 6 ? row.slice(0, 1) + row.slice(1, 6).replace(/\./g, 'a') + row[6] + row.slice(7, 12).replace(/\./g, 'b') + row.slice(12) : row));
    let s = put(setup(header, grid), 'safecracker', 5, 4);
    expect(playerView(s).guards).toEqual([]);
    const r = step(s, { kind: 'peek', thief: 'safecracker', at: at(6, 4) });
    expect(r.state.crew[1]!.ap).toBe(1);
    expect(r.state.alarm).toBeNull();
    expect(r.events).toEqual([{ type: 'peeked', thief: 'safecracker', at: at(6, 4) }]);
    expect(playerView(r.state).guards.map((g) => g.id)).toEqual(['g1']);
    expect(playerView(r.state).surveyed).toEqual([0, 1]);
    s = step(r.state, end).state;
    expect(playerView(s).guards.map((g) => g.id)).toEqual(['g1']);
    expect(playerView(s).surveyed).toEqual([0, 1]);
  });

  it('keeps a scoped-out room live after the thief who saw it is arrested, until its guard walks into an unscoped room', () => {
    // Room a (left) and room b (right), joined by a door at 6,4. The crew left in the van sees neither.
    const grid = DOORS('+').map((row, y) => (y >= 2 && y <= 6 ? row.slice(0, 1) + row.slice(1, 6).replace(/\./g, 'a') + row[6] + row.slice(7, 12).replace(/\./g, 'b') + row.slice(12) : row));
    let s = setup(['room a Left', 'room b Right', 'guard g1 W 5,4'], grid);
    s.alarm = { police: 30, cause: 'night clock' };
    Object.assign(guard(s), { mode: 'hunt', investigate: at(1, 4) });
    s = run(put(s, 'muscle', 2, 4), [move('muscle', 'E'), end]).state;
    expect(s.arrested).toEqual(['muscle']);
    expect(s.surveyed).toEqual([0]);
    // Nobody can see room a now, but the crew scoped it out: g1 stays shown, wherever it walks in it.
    const shown = (st: State) => playerView(st).guards.map((g) => g.pos);
    expect(shown(s)).toEqual([guard(s).pos]);
    // Evidence there shows too: had g1 been subdued where it stands, the body is marked.
    const body = structuredClone(s);
    guard(body).subdued = true;
    expect(playerView(body).evidence).toEqual([guard(body).pos]);
    // Hunting, g1 sweeps toward the target in room b: shown in room a and its doorway, hidden once in b.
    const roomAt = (st: State) => grid[guard(st).pos.y]![guard(st).pos.x];
    for (let i = 0; i < 8 && roomAt(s) !== 'b'; i++) {
      s = step(s, end).state;
      if (roomAt(s) !== 'b') expect(shown(s)).toEqual([guard(s).pos]);
    }
    expect(roomAt(s)).toBe('b');
    const v = playerView(s);
    expect(v.guards).toEqual([]);
    // The marker stays on the doorway, the last scoped tile it crossed.
    expect(v.lastSeen).toEqual([{ guard: 'g1', pos: at(6, 4) }]);
  });

  it('always shows guards on the grounds and street', () => {
    const yard = ['=VVV====', ',,,,,,,,', '%%%%%%%%', ',,,,,,T,'];
    const s = setup(['guard g1 W 7,3'], yard);
    expect(playerView(s).guards.map((g) => g.id)).toEqual(['g1']);
  });

  it('forecasts the next security phase with the crew in place, so a door a thief holds open stays open', () => {
    // g1 walks east to 4,4; with the Safecracker in the doorway it sees through to 8,4.
    const holding = put(setup(['guard g1 E 2,4 9,4'], DOORS('+')), 'safecracker', 6, 4);
    expect(nextTurn(holding).watched).toContainEqual(at(8, 4));
    const shut = put(setup(['guard g1 E 2,4 9,4'], DOORS('+')), 'safecracker', 5, 2);
    expect(nextTurn(shut).watched).not.toContainEqual(at(8, 4));
  });
});

describe('travel orders (3.2)', () => {
  const replayed = (start: State, actions: { kind: string }[]) => {
    let s = start;
    const out: State[] = [];
    for (const a of actions) {
      s = step(s, a as never).state;
      out.push(s);
    }
    return out;
  };

  it('plays exactly the states the same moves made by hand reach, over several turns, and stops when the thief arrives', () => {
    const s = setup([], ['=VVV=============', ',,,,,,,,,,,,,,,,,', ',,,,,,,,,,,,,,,,T']);
    const r = travel(s, [{ thief: 'safecracker', to: at(15, 2) }]);
    expect(r.stop).toBe('arrived');
    expect(r.actions.filter((a) => a.kind === 'end').length).toBeGreaterThan(0);
    expect(replayed(s, r.actions)).toEqual(r.states);
    expect(r.states.at(-1)!.crew[1]!.pos).toEqual(at(15, 2));
    expect(r.states.at(-1)!.clock).toBe(s.clock - r.actions.filter((a) => a.kind === 'end').length);
  });

  it('stops when a guard comes into view', () => {
    const grid = ['=VVV=============', ',,,,,,,,,,,,,,,,,', '#######.#########', '#...............T', '#################'];
    const s = setup(['guard g1 N 12,3'], grid);
    const r = travel(s, [{ thief: 'safecracker', to: at(7, 3) }]);
    expect(r.stop).toBe('guard');
    expect(playerView(r.states.at(-1)!).guards.map((g) => g.id)).toEqual(['g1']);
  });

  it('stops when a fixture or room is revealed', () => {
    const grid = ['=VVV=============', ',,,,,,,,,,,,,,,,,', '#######.#########', '#aaaaaaaaaaaaaaaT', '#################'];
    const s = setup(['room a Hall'], grid);
    const r = travel(s, [{ thief: 'safecracker', to: at(7, 3) }]);
    expect(r.stop).toBe('revealed');
  });

  it('stops when a noise is heard', () => {
    // A test chime at 10,1 rings in every security phase.
    const s = setup([], ['=VVV=============', ',,,,,,,,,,J,,,,,,', ',,,,,,,,,,,,,,,,T']);
    const r = travel(s, [{ thief: 'safecracker', to: at(15, 2) }]);
    expect(r.stop).toBe('noise');
    expect(r.actions.at(-1)).toEqual({ kind: 'end' });
  });

  it('stops when a footstep ripple shows', () => {
    const grid = ['=VVV=============', ',,,,,,,,,,,,,,,,,', '##########.######', '#.........+.....T', '#################'];
    const s = setup(['guard g1 S 14,3 11,3'], grid);
    const r = travel(s, [{ thief: 'safecracker', to: at(16, 1) }]);
    expect(r.stop).toBe('footsteps');
    expect(r.actions.at(-1)).toEqual({ kind: 'end' });
  });

  it('never steps onto a watched tile the crew can see, and never opens a door', () => {
    // A guard on the street faces south over the yard; the route bends round its cone.
    const yard = ',,,,,,,,,,,,,,,,,';
    const s = setup(['guard g1 S 9,0'], ['=VVV=============', yard, yard, yard, yard, yard, yard, ',,,,,,,,,,,,,,,,T']);
    const r = travel(s, [{ thief: 'safecracker', to: at(15, 1) }]);
    expect(r.stop).toBe('arrived');
    let before = s;
    for (const [i, a] of r.actions.entries()) {
      if (a.kind === 'move') {
        const watchedNow = visibleWatched(before);
        const from = before.crew.find((t) => t.kind === a.thief)!.pos;
        let p = from;
        for (const d of a.path!) {
          p = { x: p.x + DELTA[d].x, y: p.y + DELTA[d].y };
          expect(watchedNow).not.toContainEqual(p);
        }
      }
      before = r.states[i]!;
    }
    const door = setup([], ['=VVV======', '#####+####', '#........T', '##########']);
    expect(travel(door, [{ thief: 'safecracker', to: at(5, 2) }]).stop).toBe('blocked');
  });

  it('plans on what the crew knows: it walks toward a column left off the plan instead of round it, and stops when it shows', () => {
    // Two corridors join the ends; the short one hides a column the crew has not seen (#10).
    const grid = ['=VVV=================', '#####################', '#...........I.......#', '#.#################.#', '#...................#', '#T###################'];
    const s = put(setup(['offplan 12,2'], grid), 'safecracker', 1, 2);
    const r = travel(s, [{ thief: 'safecracker', to: at(19, 2) }]);
    expect(r.actions[0]).toEqual({ kind: 'move', thief: 'safecracker', path: ['E', 'E', 'E', 'E'] });
    expect(r.stop).toBe('revealed');
    expect(playerView(r.states.at(-1)!).fixtures.map((f) => f.id)).toContain('tall-12-2');
  });
});
