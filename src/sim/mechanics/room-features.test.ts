// Room features (#77, SPEC.md 3.1): tall features block movement and sight,
// low features and rope barriers block movement only, and every mover is
// blocked by all of them, including kinds of mover added later, except that
// the Acrobat steps over benches and ropes, never glass or tall features (#8).

import { describe, expect, it } from 'vitest';
import { newState, parseMuseum } from '../museum.ts';
import ROOM_FEATURES from '../test-museums/room-features.txt?raw';
import type { Mover } from '../registry.ts';
import { check, step } from '../step.ts';
import { end, move, put, run, setup } from '../test-helpers.ts';
import { renderText } from '../text.ts';
import type { State } from '../types.ts';
import { playerView } from '../view.ts';
import { allWatches, passable, pathTo } from '../world.ts';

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

  it('loads the test museum with all six looks', () => {
    const s = newState(parseMuseum('room-features', ROOM_FEATURES), ['muscle', 'safecracker', 'forger'], 'room-features');
    const looks = new Set(s.fixtures.map((f) => ('look' in f ? f.look : f.kind)));
    expect([...looks].sort()).toEqual(['bench', 'column', 'island', 'partition', 'rope', 'sculpture'].concat('case', 'door').sort());
  });
});
