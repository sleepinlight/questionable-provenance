// "Work the dial" and "Lift it level" (SPEC.md 3.11, #72), played through
// their own solver and by hand at every level the rules can ask for. The
// games only touch the drawing in draw(), which these tests never call.

import { describe, expect, it } from 'vitest';
import { dial } from './dial.ts';
import type { At, GameDef, GameRun, GameStart } from './game.ts';
import { lift } from './lift.ts';

const svg = null as unknown as SVGSVGElement;
const go = (game: GameDef, o: Partial<GameStart> = {}): GameRun =>
  game.start(svg, { seed: '3f9a01c2', level: 2, fumbles: 0, relaxed: false, still: false, target: 'museum-1', ...o });

/** Play the solver's inputs until the game is won; returns the inputs used, or throws after too many. */
function solve(run: GameRun): number {
  for (let n = 1; n < 500; n++) {
    const step = run.solve(0);
    if (typeof step === 'number') {
      if (run.press(0)) return n;
      continue;
    }
    const path = Array.isArray(step) ? step : [step];
    let won = run.press(0, path[0]);
    for (const p of path.slice(1, -1)) won ||= !!run.drag?.(0, p, 'move');
    won ||= !!run.drag?.(0, path.at(-1)!, 'up');
    if (won) return n;
  }
  throw new Error('the solver did not win');
}

const SEEDS = ['3f9a01c2', '00000001', 'ffffffff', '9c2e7a10', '5d1b44e8'];

describe('the solver wins every level', () => {
  for (const game of [dial, lift]) {
    it(`${game.name}: levels 0 to 4, after fumbles and relaxed`, () => {
      for (const seed of SEEDS) {
        for (const level of [0, 1, 2, 3, 4]) expect(solve(go(game, { seed, level }))).toBeGreaterThan(0);
        expect(solve(go(game, { seed, fumbles: 3 }))).toBeGreaterThan(0);
        expect(solve(go(game, { seed, relaxed: true }))).toBeGreaterThan(0);
      }
    });
  }
});

describe('work the dial', () => {
  /** Turn with the arrow keys until the dial stands on what the solver is aiming for, and return that number's key presses. */
  const aim = (run: GameRun): { keys: number; key: string } => {
    const path = run.solve(0) as At[];
    const key = path[1]!.x > path[0]!.x ? 'ArrowRight' : 'ArrowLeft';
    // Every stroke but the last turns 8 numbers; read the last from its angle (9 degrees a number).
    const angle = (p: At) => Math.atan2(p.x - 120, 122 - p.y);
    const [a, b] = [path.at(-2)!, path.at(-1)!].map(angle) as [number, number];
    const last = Math.round(Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) / (Math.PI / 20));
    return { keys: (path.length - 2) * 8 + last, key };
  };

  it('sets a number by keyboard only when turned the right way onto it, and a near miss drops the last one', () => {
    const run = go(dial, { level: 3 });
    const first = aim(run);
    expect(first.key).toBe('ArrowRight');
    for (let i = 0; i < first.keys - 1; i++) run.key!(0, first.key);
    // One short: inside the glow but off the number, with none set yet.
    expect(run.press(0)).toBe(false);
    expect(run.note).toBe('Missed.');
    run.key!(0, first.key);
    run.press(0);
    expect(run.note).toBe('');
    // The second number turns left; one short of it is a near miss, which drops the first.
    const second = aim(run);
    expect(second.key).toBe('ArrowLeft');
    for (let i = 0; i < second.keys - 1; i++) run.key!(0, 'ArrowLeft');
    expect(run.press(0)).toBe(false);
    expect(run.note).toBe('Missed. The last number slipped.');
    expect(aim(run).key).toBe('ArrowRight');
  });

  it('does not set a number reached by turning the wrong way', () => {
    const run = go(dial, { level: 3 });
    const first = aim(run);
    for (let i = 0; i < 40 - first.keys; i++) run.key!(0, 'ArrowLeft');
    expect(run.press(0)).toBe(false);
    expect(run.note).toBe('Turn it right for this number.');
    expect(aim(run).keys).toBe(40);
  });

  it('lets go away from the glow as a new grip, costing nothing', () => {
    const run = go(dial);
    const path = run.solve(0) as At[];
    run.press(0, path[0]);
    expect(run.drag!(0, path[1]!, 'up')).toBe(false);
    expect(run.note).toBe('');
    expect(solve(run)).toBeGreaterThan(0);
  });
});

describe('lift it level', () => {
  it('tips back onto the hooks when the hand drifts off level, and sets down when let go', () => {
    const run = go(lift, { level: 4 });
    const path = run.solve(0) as At[];
    run.press(0, path[0]);
    expect(run.drag!(0, { x: path[0]!.x + 120, y: path[0]!.y - 10 }, 'move')).toBe(false);
    expect(run.note).toBe('It tipped off level. Back on the hooks.');
    // The solver's first stroke at level 4 stops short of the top.
    expect(path.length).toBeGreaterThan(2);
    run.press(0, path[0]);
    run.drag!(0, path[1]!, 'move');
    expect(run.drag!(0, path[1]!, 'up')).toBe(false);
    expect(run.note).toBe('Set down on the hooks.');
    expect(solve(run)).toBe(1);
  });

  it('checks the bubble the whole way up, so one flick to the top cannot skip the pull', () => {
    for (const seed of SEEDS) {
      const run = go(lift, { seed, level: 4 });
      const path = run.solve(0) as At[];
      run.press(0, path[0]);
      expect(run.drag!(0, path.at(-1)!, 'move')).toBe(false);
      expect(run.note).toBe('It tipped off level. Back on the hooks.');
    }
  });

  it('gives wider marks at lower levels, after a fumble and when relaxed', () => {
    // A hand held out to the side, lifting a little: wide marks hold, narrow ones tip.
    const tips = (o: Partial<GameStart>, side: number): boolean => {
      const run = go(lift, o);
      run.press(0, { x: 200, y: 160 });
      run.drag!(0, { x: 200 + side, y: 159 }, 'move');
      return run.note !== '';
    };
    const widest = (o: Partial<GameStart>) => {
      let side = 0;
      while (!tips(o, side + 1)) side++;
      return side;
    };
    const at = [0, 1, 2, 3, 4].map((level) => widest({ level }));
    expect(at).toEqual([...at].sort((a, b) => b - a));
    expect(new Set(at).size).toBe(5);
    expect(widest({ level: 3, fumbles: 1 })).toBeGreaterThan(widest({ level: 3 }));
    expect(widest({ level: 3, relaxed: true })).toBeGreaterThan(widest({ level: 3 }));
  });
});
