// Room features (#77, SPEC.md 3.1): tall features block movement and sight,
// low features and rope barriers block movement only, and every mover is
// blocked by all of them, including kinds of mover added later, except that
// the Acrobat steps over benches and ropes, never glass or tall features (#8).

import { describe, expect, it } from 'vitest';
import { newState, parseMuseum } from '../museum.ts';
import ROOM_FEATURES from '../test-museums/room-features.txt?raw';
import type { Mover } from '../registry.ts';
import { check, forecast, step } from '../step.ts';
import { end, move, put, run, setup } from '../test-helpers.ts';
import { renderText } from '../text.ts';
import type { State, ThiefKind } from '../types.ts';
import { playerView } from '../view.ts';
import { allWatches, passable, pathTo, watcherOf } from '../world.ts';

const LOOKS = [
  { ch: 'I', kind: 'tall', look: 'column' },
  { ch: 'H', kind: 'tall', look: 'partition' },
  { ch: 'P', kind: 'tall', look: 'sculpture' },
  { ch: 'B', kind: 'low', look: 'bench' },
  { ch: 'Q', kind: 'low', look: 'island' },
  { ch: ':', kind: 'rope' },
] as const;

/** A guard at 1,3 facing east down a corridor, with `ch` on 3,3. */
const corridor = (ch: string) =>
  setup(
    ['guard g1 E 1,3'],
    ['VVV========', '###########', '#.........#', `#..${ch}......#`, '#.........#', '#........T#', '###########'],
  );

const watched = (s: State, x: number, y: number) => allWatches(s).some((w) => w.tiles.some((p) => p.x === x && p.y === y));

describe('room features', () => {
  it('reads each map character as its kind and look, and prints it back', () => {
    for (const { ch, kind, ...rest } of LOOKS) {
      const s = corridor(ch);
      const f = s.fixtures.find((x) => x.pos.x === 3 && x.pos.y === 3);
      expect(f).toMatchObject({ kind, ...rest });
      expect(renderText(s, { rulers: false }).split('\n')[4]![3]).toBe(ch);
    }
  });

  it('stops a guard cone at a column, a partition and a sculpture, and not at a bench, an island or a rope', () => {
    for (const { ch, kind } of LOOKS) {
      const s = corridor(ch);
      // The feature's own tile is in view, like a closed door's face; the tile straight behind it is the test.
      expect(watched(s, 4, 3), ch).toBe(kind !== 'tall');
      expect(watched(s, 5, 3), ch).toBe(kind !== 'tall');
    }
  });

  it('blocks every mover from every look: guards, each thief, and a kind of mover the rules do not know yet', () => {
    // Night staff (#51) widen Mover later; a feature must block them with no edit here.
    const staff = { type: 'staff', id: 'c1' } as unknown as Mover;
    for (const { ch } of LOOKS) {
      const s = corridor(ch);
      const movers: Mover[] = [{ type: 'guard', id: 'g1' }, { type: 'thief', kind: 'muscle' }, { type: 'thief', kind: 'safecracker' }, staff];
      for (const m of movers) expect(passable(s, { x: 3, y: 3 }, m), `${ch} ${JSON.stringify(m)}`).toBe(false);
    }
  });

  it('lets the Acrobat step over a bench and a rope, and not an island or a tall feature', () => {
    const over = new Set(['B', ':']);
    for (const { ch } of LOOKS) {
      const s = setup([], ['VVV========', '###########', '#.........#', `#..${ch}......#`, '#.........#', '#........T#', '###########'], ['acrobat', 'muscle', 'safecracker']);
      put(s, 'acrobat', 2, 3);
      expect(passable(s, { x: 3, y: 3 }, { type: 'thief', kind: 'acrobat' }), ch).toBe(over.has(ch));
      // Straight across the feature in one move, or refused.
      expect(check(s, move('acrobat', 'EE')) === null, ch).toBe(over.has(ch));
      // Everyone else is still blocked.
      expect(passable(s, { x: 3, y: 3 }, { type: 'thief', kind: 'muscle' }), ch).toBe(false);
    }
  });

  it('refuses a thief move onto a feature, and lets the move go round it', () => {
    for (const { ch } of LOOKS) {
      const s = put(setup([], ['VVV========', '###########', '#.........#', `#..${ch}......#`, '#.........#', '#........T#', '###########']), 'muscle', 2, 4);
      expect(check(s, move('muscle', 'NE')), ch).toMatch(/./);
      const r = step(s, move('muscle', 'EEN'));
      expect(r.state.crew.find((t) => t.kind === 'muscle')!.pos, ch).toEqual({ x: 4, y: 3 });
    }
  });

  it('walks a patrolling guard round each feature, never onto it', () => {
    for (const { ch } of LOOKS) {
      // A loop straight through the feature's tile at 4,3: the guard must step round it.
      let s = setup(
        ['guard g1 E 1,3 7,3'],
        ['VVV========', '###########', '#.........#', `#...${ch}.....#`, '#.........#', '#........T#', '###########'],
      );
      const mover = { type: 'guard', id: 'g1' } as const;
      const path = pathTo(s, mover, { x: 1, y: 3 }, { x: 7, y: 3 })!;
      expect(path.length, ch).toBe(8);
      const stood: string[] = [];
      for (let turn = 0; turn < 8; turn++) {
        const r = run(s, [end]);
        s = r.state;
        for (const e of r.events) if (e.type === 'guardMoved') stood.push(...e.path.map((p) => `${p.x},${p.y}`));
      }
      expect(stood, ch).not.toContain('4,3');
      expect(stood, ch).toContain('4,2');
      expect(stood, ch).toContain('7,3');
      expect(s.status, ch).toBe('playing');
    }
  });

  it('keeps an off-plan column hidden from the crew until its room is seen', () => {
    const grid = ['VVV=======', '##########', '#aaaa#bbb#', '#aaaa+bIb#', '#aaaa#bbb#', '#aaaa#bbT#', '##########'];
    let s = setup(['room a Hall', 'room b Store', 'offplan 7,3'], grid);
    s = put(s, 'muscle', 2, 3);
    s = put(s, 'safecracker', 1, 5);
    expect(s.fixtures.some((f) => f.kind === 'tall')).toBe(true);
    expect(playerView(s).fixtures.some((f) => f.kind === 'tall')).toBe(false);
    s = run(s, [move('muscle', 'EEE')]).state;
    expect(playerView(s).fixtures).toContainEqual(expect.objectContaining({ kind: 'tall', look: 'column', pos: { x: 7, y: 3 } }));
  });

  describe('low cover (3.3)', () => {
    const CREW = ['muscle', 'safecracker', 'forger'] as const;
    /** A 13 by 13 open room with `ch` at 7,7; the crew waits in the van, out of every sight line. */
    const room = (ch: string, header: string[], crew: readonly ThiefKind[] = CREW, camera?: number) => {
      const rows = ['VVV==========', '#############'];
      for (let y = 2; y < 15; y++) rows.push(y === 14 ? '#############' : `#${[...Array(11)].map((_, x) => (x + 1 === 7 && y === 7 ? ch : x + 1 === camera && y === 7 ? 'C' : '.')).join('')}#`);
      rows[13] = '#..........T#';
      return setup(header, rows, [...crew]);
    };
    const STEP = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] } as const;

    it('hides the tile behind a bench or island from a guard 4 tiles away on every side, and not from 3', () => {
      for (const ch of ['B', 'Q']) {
        for (const [facing, [dx, dy]] of Object.entries(STEP)) {
          // The guard looks along `facing` at the feature; the tile behind is one further on.
          const behind = { x: 7 + dx, y: 7 + dy };
          const far = room(ch, [`guard g1 ${facing} ${7 - 3 * dx},${7 - 3 * dy}`]);
          const near = room(ch, [`guard g1 ${facing} ${7 - 2 * dx},${7 - 2 * dy}`]);
          expect(watched(far, behind.x, behind.y), `${ch} ${facing} at 4`).toBe(false);
          expect(watched(near, behind.x, behind.y), `${ch} ${facing} at 3`).toBe(true);
          // The feature's own tile and the tile two behind it stay in view: cover is one tile deep.
          expect(watched(far, 7, 7), `${ch} ${facing} feature`).toBe(true);
          expect(watched(near, 7 + 2 * dx, 7 + 2 * dy), `${ch} ${facing} two behind`).toBe(true);
        }
      }
    });

    it('hides the tile behind a bench from a camera beyond 3 tiles, and not from 3', () => {
      // Cameras see through the same sightLine; a camera at x on row 7 faces east toward the bench at 7,7.
      const cam = (x: number) => room('B', [`camera ${x},7 E`], CREW, x);
      expect(watched(cam(3), 8, 7)).toBe(false);
      expect(watched(cam(5), 8, 7)).toBe(true);
      expect(watched(cam(3), 9, 7)).toBe(true);
    });

    it('hides along the line of sight, so a diagonal look is covered too, and the near side is never covered', () => {
      // From 3,3 the line to 8,8 runs over the bench at 7,7.
      const s = room('B', ['guard g1 S 3,3']);
      expect(watched(s, 8, 8)).toBe(false);
      // 6,7 lies in front of the bench from a guard at 2,7: nothing low stands before it.
      expect(watched(room('B', ['guard g1 E 2,7']), 6, 7)).toBe(true);
      // A tall feature hides the tile behind it at any range, even from next door.
      expect(watched(room('I', ['guard g1 E 6,7']), 8, 7)).toBe(false);
    });

    it('never hides the Acrobat stepping onto a bench in a far guard’s view, and hides her one step on, behind it', () => {
      // The guard at 3,7 is 4 tiles from the bench at 7,7: beyond low-cover range.
      const s = put(room('B', ['guard g1 E 3,7'], ['acrobat', 'muscle', 'safecracker']), 'acrobat', 7, 6);
      const onBench = step(s, move('acrobat', 'S'));
      expect(onBench.state.crew.find((t) => t.kind === 'acrobat')!.pos).toEqual({ x: 7, y: 7 });
      expect(onBench.events).toContainEqual(expect.objectContaining({ type: 'glimpsed', thief: 'acrobat', by: 'g1' }));
      // The same walk from the far side of the bench, ending behind it, is never seen.
      const behind = step(put(room('B', ['guard g1 E 3,7'], ['acrobat', 'muscle', 'safecracker']), 'acrobat', 8, 6), move('acrobat', 'S'));
      expect(behind.state.crew.find((t) => t.kind === 'acrobat')!.pos).toEqual({ x: 8, y: 7 });
      expect(behind.events.map((e) => e.type)).not.toContain('glimpsed');
      expect(watcherOf(behind.state, behind.state.crew.find((t) => t.kind === 'acrobat')!)).toBeNull();
    });

    it('lets a thief step behind a bench unseen at 4 tiles, and glimpses the same step at 3, through the real step', () => {
      const walk = (gx: number) => step(put(room('B', [`guard g1 E ${gx},7`]), 'safecracker', 8, 6), move('safecracker', 'S'));
      const hidden = walk(4);
      expect(hidden.state.crew.find((t) => t.kind === 'safecracker')!.pos).toEqual({ x: 8, y: 7 });
      expect(hidden.events.map((e) => e.type)).not.toContain('glimpsed');
      expect(walk(5).events.map((e) => e.type)).toContain('glimpsed');
    });

    it('hides a guard behind a bench from the crew the same way, and shows the guard at 3 tiles', () => {
      // The guard faces away from the thief, so only the crew's view is tested.
      const crewSeesGuard = (tx: number) => playerView(put(room('B', ['guard g1 E 8,7']), 'safecracker', tx, 7)).guards.map((g) => g.id);
      expect(crewSeesGuard(4)).toEqual([]);
      expect(crewSeesGuard(5)).toEqual(['g1']);
    });

    it('lists each tile only cover hides from a guard the crew can see, with the bench, the guard and the note (#130)', () => {
      // The safecracker at 4,9 sees the guard at 4,7, which looks east over the bench at 7,7.
      const seenBy = (header: string[], ch = 'B') => playerView(put(room(ch, header), 'safecracker', 4, 9)).covered;
      const bench = room('B', []).fixtures.find((f) => f.kind === 'low')!.id;
      expect(seenBy(['guard g1 E 4,7'])).toEqual([{ at: { x: 8, y: 7 }, by: 'g1', fixture: bench, note: 'hidden behind the bench: too far to see over' }]);
      expect(seenBy(['guard g1 E 4,7'], 'Q').map((c) => c.note)).toEqual(['hidden behind the display island: too far to see over']);
      // Within 3 tiles the guard sees over it: nothing is covered.
      expect(seenBy(['guard g1 E 5,7'])).toEqual([]);
      // A second guard close by on the far side sees the tile, so it is not safe and not listed.
      expect(seenBy(['guard g1 E 4,7', 'guard g2 W 10,7'])).toEqual([]);
      // A bench the crew does not know of yet says nothing.
      expect(seenBy(['guard g1 E 4,7', 'offplan 7,7'])).toEqual([]);
      // A guard the crew cannot see says nothing: the crew waits in the van.
      expect(playerView(room('B', ['guard g1 E 4,7'])).covered).toEqual([]);
    });

    it('agrees with the tint and the next-turn forecast the crew sees', () => {
      // The crew sees the guard from beside it; the guard's tint skips the covered tile.
      const s = put(room('B', ['guard g1 E 4,7']), 'safecracker', 4, 9);
      const tiles = (ps: { x: number; y: number }[]) => ps.map((p) => `${p.x},${p.y}`);
      expect(tiles(playerView(s).watched)).toContain('7,7');
      expect(tiles(playerView(s).watched)).not.toContain('8,7');
      expect(tiles(forecast(s).flatMap((w) => w.tiles))).not.toContain('8,7');
    });
  });

  it('loads the test museum with all six looks', () => {
    const s = newState(parseMuseum('room-features', ROOM_FEATURES), ['muscle', 'safecracker', 'forger'], 'room-features');
    const looks = new Set(s.fixtures.map((f) => ('look' in f ? f.look : f.kind)));
    expect([...looks].sort()).toEqual(['bench', 'column', 'island', 'partition', 'rope', 'sculpture'].concat('case', 'door').sort());
  });
});
