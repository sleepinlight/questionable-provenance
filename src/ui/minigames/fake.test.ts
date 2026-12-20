import { describe, expect, it } from 'vitest';
import { fakePuzzle } from './fake.ts';

// Every swap must be checkable: three differences, each in its own cell with
// none next to another, so a click or the keyboard cursor finds exactly one.
describe('Check the fake', () => {
  it('always has three differences apart from each other, at every level', () => {
    for (const level of [1, 2, 3]) {
      for (let i = 0; i < 500; i++) {
        const { diffs } = fakePuzzle({ seed: (i * 2654435761 >>> 0).toString(16), level, fumbles: 0, relaxed: false });
        expect(diffs).toHaveLength(3);
        for (const a of diffs) for (const b of diffs) if (a !== b) expect(Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row))).toBeGreaterThan(1);
      }
    }
  });

  it('is the same puzzle on a retry, with more time and a wider hit for two fumbles', () => {
    const at = (fumbles: number, relaxed = false) => fakePuzzle({ seed: '9e3779b9', level: 2, fumbles, relaxed });
    expect(at(3).diffs).toEqual(at(0).diffs);
    expect(at(1).budget!).toBeGreaterThan(at(0).budget!);
    expect(at(3)).toEqual({ ...at(2), diffs: at(2).diffs });
    expect(at(0, true).budget).toBeNull();
    expect(at(0, true).hit).toBeGreaterThan(at(0).hit);
  });
});
