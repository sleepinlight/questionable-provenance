// Which crews can win a museum at all, and the clean answers the floor plan
// shows (#11).

import { describe, expect, it } from 'vitest';
import { canWin, planAnswers, winningCrews } from './crews.ts';
import { fixture, register } from './registry.ts';
import { newState, parseMuseum } from './museum.ts';
import { handMadeMuseum } from './museums/index.ts';

const museum = (header: string[], grid: string[], weight = 'light') =>
  parseMuseum('test', [`target ${weight} Test | Nobody | 2026 | note`, ...header, '---', ...grid].join('\n'));

declare module './types.ts' {
  interface FixtureKinds {
    cyclegate: { open: boolean; cycles: boolean };
  }
}

// A test fixture on a cycle, as laser beams are: Q opens and shuts every
// security phase, q never opens. Registered here only; Vitest keeps it in this file.
register({
  id: 'zz-test-cyclegate',
  fixtures: [
    fixture({
      kind: 'cyclegate',
      glyphs: { Q: () => ({ open: false, cycles: true }), q: () => ({ open: false, cycles: false }) },
      glyph: (f) => (f.open ? '/' : 'Q'),
      blocksMove: (_state, f) => !f.open,
    }),
  ],
  securityPhase(ctx) {
    for (const f of ctx.state.fixtures) if (f.kind === 'cyclegate' && f.cycles) f.open = !f.open;
  },
});

/** The only way in is a locked door at 2,2; a guard stands at its post inside, facing the door. */
const LOCKED = [
  '=VVV=',
  ',,,,,',
  '##L##',
  '#...#',
  '#.T.#',
  '#####',
];

/** The target behind two locked doors, at 2,2 and 3,3. */
const CHAIN = ['=VVV==', ',,,,,,', '##L###', '#..L.#', '#..#T#', '######'];

describe('canWin', () => {
  it('needs someone who gets through the only door: picking and forcing both count, nobody else does', () => {
    const m = museum(['guard g1 N 3,3'], LOCKED);
    expect(canWin(m, ['forger'])).toBe(false);
    expect(canWin(m, ['safecracker'])).toBe(true);
    // Forcing is loud and evidence, but it is a way in (section 5 fallback).
    expect(canWin(m, ['muscle'])).toBe(true);
  });

  it('does not count guards: a guard at the only open door has a fallback (a knock)', () => {
    const m = museum(['guard g1 N 2,3'], ['=VVV=', ',,,,,', '##+##', '#...#', '#.T.#', '#####']);
    expect(canWin(m, ['forger'])).toBe(true);
  });

  it('follows a chain of doors: the target sits behind two locked doors', () => {
    const m = museum([], CHAIN);
    expect(canWin(m, ['forger', 'muscle'])).toBe(true);
    expect(canWin(m, ['forger'])).toBe(false);
  });

  it('waits for a fixture on a cycle to open, and fails at one that never does', () => {
    const gate = (g: string) => museum([], ['=VVV=', ',,,,,', `##${g}##`, '#...#', '#.T.#', '#####']);
    expect(canWin(gate('Q'), ['forger'])).toBe(true);
    expect(canWin(gate('q'), ['forger'])).toBe(false);
  });

  it('judges a crew as a set: every seating on museum 1 gives the same answer', () => {
    const m = handMadeMuseum('museum-1');
    const orders = [
      ['muscle', 'safecracker', 'forger'],
      ['muscle', 'forger', 'safecracker'],
      ['safecracker', 'muscle', 'forger'],
      ['safecracker', 'forger', 'muscle'],
      ['forger', 'muscle', 'safecracker'],
      ['forger', 'safecracker', 'muscle'],
    ];
    expect(orders.map((crew) => canWin(m, crew))).toEqual(orders.map(() => true));
    expect(winningCrews(m)).toEqual([['forger', 'muscle', 'safecracker']]);
  });
});

describe('planAnswers', () => {
  it('lists only thieves with their own quiet answer that leaves no evidence', () => {
    const m = museum([], LOCKED);
    const answers = planAnswers(newState(m, ['muscle'], 'test'));
    // The Muscle forces the door, loudly: not clean. Smashing the case is anyone's, and loud.
    expect(answers).toEqual([
      { fixture: 'door-2-2', at: { x: 2, y: 2 }, answers: [{ thief: 'safecracker', label: 'Pick lock' }] },
      {
        fixture: 'case-2-4',
        at: { x: 2, y: 4 },
        answers: [
          { thief: 'forger', label: 'Swap fake' },
          { thief: 'safecracker', label: 'Open case' },
        ],
      },
    ]);
  });

  it('never shows a fixture left off the plan that the crew has not seen', () => {
    const m = museum(['offplan 3,3'], CHAIN);
    expect(planAnswers(newState(m, ['muscle'], 'test')).map((a) => a.fixture)).toEqual(['door-2-2', 'case-4-4']);
  });

  it('marks the heavy target for thieves who carry it at full speed', () => {
    const m = museum([], ['=VVV=', ',,,,,', '##+##', '#...#', '#.T.#', '#####'], 'heavy');
    expect(planAnswers(newState(m, ['muscle'], 'test')).find((a) => a.fixture === null)).toEqual({
      fixture: null,
      at: { x: 2, y: 4 },
      answers: [{ thief: 'muscle', label: 'Carries it at full speed' }],
    });
  });
});
