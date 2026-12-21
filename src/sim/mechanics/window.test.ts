// Ways in (#228): breakable windows, and the Acrobat unbolting a door to the
// outside from the inside.

import { describe, expect, it } from 'vitest';
import { check } from '../step.ts';
import { end, move, put, run, setup } from '../test-helpers.ts';
import type { Action, State } from '../types.ts';
import { evidenceAt } from '../world.ts';

const at = (x: number, y: number) => ({ x, y });
const breakAt = (x: number, y: number): Action => ({ kind: 'break', thief: 'muscle', at: at(x, y) });

// A window at 2,2 in the north wall. g1 stands 5.4 tiles from it, inside earshot; g2 is out of earshot.
const WINDOWED = ['=VVV======', ',,,,,,,,,,', '##W#######', '#........#', '#........#', '#......T.#', '##########'];
const guards = ['guard g1 N 7,4', 'guard g2 N 8,5'];
function windowed(): State {
  return put(setup(guards, WINDOWED), 'muscle', 2, 1);
}

describe('windows', () => {
  it('stop everyone while shut', () => {
    expect(check(windowed(), move('muscle', 'S'))).toMatch(/cannot enter/);
  });

  it('break loudly: guards in earshot come to the window, and then anyone walks through', () => {
    const { state, events } = run(windowed(), [breakAt(2, 2)]);
    const noise = events.find((e) => e.type === 'noise');
    expect(noise).toMatchObject({ at: at(2, 2), radius: 6, cause: 'window', guards: ['g1'] });
    expect(state.guards.map((g) => [g.id, g.mode, g.investigate])).toEqual([
      ['g1', 'investigate', at(2, 2)],
      ['g2', 'patrol', null],
    ]);
    expect(check(state, move('muscle', 'SS'))).toBeNull();
  });

  it('leave no evidence: the guard who comes to look at the broken window does not start the alarm', () => {
    let { state } = run(windowed(), [breakAt(2, 2), move('muscle', 'N')]);
    for (let i = 0; i < 4; i++) state = run(state, [end]).state;
    expect(state.guards[0]!.pos.y).toBeLessThanOrEqual(3);
    expect(evidenceAt(state)).toEqual([]);
    expect(state.alarm).toBeNull();
  });
});

// A locked door to the outside at 2,2, and a locked door between rooms at 2,4.
const BOLTED = ['=VVV=', ',,,,,', '##L##', '#...#', '##L##', '#.T.#', '#####'];
const unbolt = (x: number, y: number): Action => ({ kind: 'unbolt', thief: 'acrobat', at: at(x, y) });

describe('unbolting', () => {
  const crew = ['acrobat', 'muscle', 'safecracker'] as const;

  it('lets the Acrobat open a locked door to the outside from inside, quietly and with no evidence', () => {
    const s = put(setup([], BOLTED, [...crew]), 'acrobat', 2, 3);
    const { state, events } = run(s, [unbolt(2, 2)]);
    expect(events.map((e) => e.type)).toEqual(['doorUnbolted']);
    expect(evidenceAt(state)).toEqual([]);
    // The crew waiting outside walks straight in.
    expect(check(put(state, 'muscle', 2, 1), move('muscle', 'S'))).toBeNull();
  });

  it('works only from the inside, only on doors to the outside, and only for the Acrobat', () => {
    const s = setup([], BOLTED, [...crew]);
    expect(check(put(structuredClone(s), 'acrobat', 2, 1), unbolt(2, 2))).toBe('only from the inside');
    expect(check(put(structuredClone(s), 'acrobat', 2, 3), unbolt(2, 4))).toBe('only doors to the outside');
    expect(check(put(structuredClone(s), 'safecracker', 2, 3), { ...unbolt(2, 2), thief: 'safecracker' })).not.toBeNull();
  });
});
