// Which crews can win a museum at all, and the clean answers the floor plan
// shows (#11).

import { describe, expect, it } from 'vitest';
import { canWin, cleanWorks, crewCount, crewKey, crewReport, planAnswers, winningCrews } from './crews.ts';
import { allThieves, fixture, register } from './registry.ts';
import { newState, parseMuseum } from './museum.ts';
import { handMadeMuseum } from './museums/index.ts';
import hackerText from './test-museums/hacker.txt?raw';

const museum = (header: string[], grid: string[], weight = 'light') =>
  parseMuseum('test', [`target ${weight} Test | Nobody | 2026 | note`, ...header, '---', ...grid].join('\n'));

declare module './types.ts' {
  interface FixtureKinds {
    cyclegate: { open: boolean; cycles: boolean };
  }
}

// A test fixture on a cycle, as laser beams are: 1 opens and shuts every
// security phase, 2 never opens. Digits, since letters are rooms and
// mechanics claim capitals. Registered here only; Vitest keeps it in this file.
register({
  id: 'zz-test-cyclegate',
  fixtures: [
    fixture({
      kind: 'cyclegate',
      glyphs: { '1': () => ({ open: false, cycles: true }), '2': () => ({ open: false, cycles: false }) },
      glyph: (f) => (f.open ? '/' : '1'),
      name: () => 'test door',
      blocksMove: (_state, f) => !f.open,
    }),
  ],
  securityPhase(ctx) {
    for (const f of ctx.state.fixtures) if (f.kind === 'cyclegate' && f.cycles) f.open = !f.open;
  },
});

// Two stand-in thieves with no skills, so a crew of three (#85, #92) can be
// short of an answer. Letters chosen clear of the six thieves.
register({ id: 'zz-test-standin-1', thief: { kind: 'standin1', letter: 'X', name: 'Stand-in', move: 4, heavy: 'slow' } });
register({ id: 'zz-test-standin-2', thief: { kind: 'standin2', letter: 'Z', name: 'Stand-in', move: 4, heavy: 'slow' } });
const and = (...kinds: string[]) => [...kinds, 'standin1', 'standin2'].slice(0, 3);
const TRIO = ['muscle', 'safecracker', 'forger'];
/** Several full searches of museum 1 take a second or two, more on CI. */
const MUSEUM_1_MS = 20_000;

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
    expect(canWin(m, and('forger'))).toBe(false);
    expect(canWin(m, and('safecracker'))).toBe(true);
    // Forcing is loud and evidence, but it is a way in (section 5 fallback).
    expect(canWin(m, and('muscle'))).toBe(true);
  });

  it('does not count guards: a guard at the only open door has a fallback (a knock)', () => {
    const m = museum(['guard g1 N 2,3'], ['=VVV=', ',,,,,', '##+##', '#...#', '#.T.#', '#####']);
    expect(canWin(m, and('forger'))).toBe(true);
  });

  it('follows a chain of doors: the target sits behind two locked doors', () => {
    const m = museum([], CHAIN);
    expect(canWin(m, and('forger', 'muscle'))).toBe(true);
    expect(canWin(m, and('forger'))).toBe(false);
  });

  it('waits for a fixture on a cycle to open, and fails at one that never does', () => {
    const gate = (g: string) => museum([], ['=VVV=', ',,,,,', `##${g}##`, '#...#', '#.T.#', '#####']);
    expect(canWin(gate('1'), and('forger'))).toBe(true);
    expect(canWin(gate('2'), and('forger'))).toBe(false);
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
  }, MUSEUM_1_MS);

  it('lets every trio win museum 1: the front door is unlocked and anyone can smash the case', () => {
    const m = handMadeMuseum('museum-1');
    // Even the Forger with two stand-ins who have no skills.
    const n = allThieves().length;
    expect(winningCrews(m)).toHaveLength((n * (n - 1) * (n - 2)) / 6);
    expect(crewCount(m)).toBe((n * (n - 1) * (n - 2)) / 6);
  }, MUSEUM_1_MS);
});

describe('crewReport', () => {
  it('answers a winning crew with no suggestion, in any seating, and counts the other winners', () => {
    const m = museum(['guard g1 N 3,3'], LOCKED);
    const winners = winningCrews(m).length;
    const a = crewReport(m, and('safecracker'));
    expect(a).toEqual({ canWin: true, suggestion: null, others: winners - 1, crews: crewCount(m) });
    expect(crewReport(m, [...and('safecracker')].reverse())).toEqual(a);
  });

  it('suggests a winning crew that swaps out only one thief when one swap is enough', () => {
    const m = museum(['guard g1 N 3,3'], LOCKED);
    const pick = and('forger');
    const r = crewReport(m, pick);
    expect(r.canWin).toBe(false);
    expect(r.others).toBe(winningCrews(m).length);
    // Many winning crews keep none of these three; the suggestion keeps two.
    expect(canWin(m, r.suggestion!)).toBe(true);
    expect(r.suggestion!.filter((k) => pick.includes(k))).toHaveLength(2);
  });

  it('keeps two museums with the same id apart', () => {
    const locked = museum([], LOCKED);
    const open = museum([], ['=VVV=', ',,,,,', '##+##', '#...#', '#.T.#', '#####']);
    expect(locked.map.id).toBe(open.map.id);
    expect(crewReport(locked, and('forger')).canWin).toBe(false);
    expect(crewReport(open, and('forger')).canWin).toBe(true);
    expect(crewKey(crewReport(locked, and('forger')).suggestion!)).not.toBe(crewKey(and('forger')));
  });
});

describe('planAnswers', () => {
  it('lists only thieves with their own quiet answer that leaves no evidence', () => {
    const m = museum([], LOCKED);
    const answers = planAnswers(newState(m, TRIO, 'test'));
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
    expect(planAnswers(newState(m, TRIO, 'test')).map((a) => a.fixture)).toEqual(['door-2-2', 'case-4-4']);
  });

  it('lists a laser the Acrobat gets past, but never a room feature, which is terrain (3.1)', () => {
    const m = museum(['laser lit 3 1 1,3 2,3 3,3 4,3 5,3'], ['=VVV===', ',,,,,,,', '###+###', '#.....#', '#B:I..#', '#..T..#', '#######']);
    const answers = planAnswers(newState(m, TRIO, 'test'));
    // The bench, rope and column on row 4 stop some thieves too, but are not listed.
    expect(answers.map((a) => a.fixture)).toEqual(['case-3-5', 'laser-1-3', 'laser-2-3', 'laser-3-3', 'laser-4-3', 'laser-5-3']);
    expect(answers.find((a) => a.fixture === 'laser-1-3')?.answers).toEqual([{ thief: 'acrobat', label: 'Gets past' }]);
  });

  it('marks the heavy target for thieves who carry it at full speed', () => {
    const m = museum([], ['=VVV=', ',,,,,', '##+##', '#...#', '#.T.#', '#####'], 'heavy');
    expect(planAnswers(newState(m, TRIO, 'test')).find((a) => a.fixture === null)).toEqual({
      fixture: null,
      at: { x: 2, y: 4 },
      answers: [{ thief: 'muscle', label: 'Carries it at full speed' }],
    });
  });

  it('counts a quiet answer given from a terminal wired to the obstacle, standing at the terminal', () => {
    const m = parseMuseum('hacker', hackerText);
    const state = newState(m, ['hacker', 'grifter', 'forger'], 'test');
    const camera = planAnswers(state).find((a) => a.fixture === 'camera-5-5')!;
    expect(camera.answers.map((a) => a.thief).sort()).toEqual(['grifter', 'hacker']);
    // The Hacker loops it from next to the terminal at 3,4, nowhere near the camera.
    const loops = cleanWorks(state).filter((w) => w.fixture === 'camera-5-5');
    expect(loops.map((w) => w.thief)).toEqual(loops.map(() => 'hacker'));
    expect(loops.every((w) => Math.abs(w.from.x - 3) + Math.abs(w.from.y - 4) === 1)).toBe(true);
  });
});
