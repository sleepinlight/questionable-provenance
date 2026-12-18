import { describe, expect, it } from 'vitest';
import { decodeReplay, encodeReplay, handMadeMuseum, newState, step } from '../sim/index.ts';
import { checkStep } from './invariants.ts';
import { fuzz } from './random.ts';
import { replayState } from './replay.ts';
import { searchHeist } from './search.ts';

const museum = handMadeMuseum('museum-1');

describe('search bot', () => {
  it('wins museum 1 with Muscle and Safecracker as fast as the hand-written replay, and its replay plays back to the win', () => {
    const r = searchHeist(newState(museum, ['muscle', 'safecracker'], 'museum-1'));
    expect(r.won).toBe(true);
    expect(r.state.turn).toBeLessThanOrEqual(8);
    const replay = encodeReplay({ seed: 'museum-1', crew: ['muscle', 'safecracker'], actions: r.actions });
    const played = replayState(museum, decodeReplay(replay));
    expect(played.status).toBe('won');
    expect(played.turn).toBe(r.state.turn);
  }, 30_000);
});

describe('fuzz', () => {
  it('plays 100 random heists clean, and the random bot reaches the target', () => {
    const r = fuzz({ museum, crews: [['muscle', 'safecracker'], ['safecracker'], ['muscle']], heists: 100, maxTurns: 60 });
    expect(r.failures).toEqual([]);
    expect(r.outcomes.won + r.outcomes.lost + r.outcomes.capped).toBe(100);
    expect(r.actions.take).toBeGreaterThan(0);
  }, 30_000);

  it('catches a step that puts a thief in a wall without spending AP', () => {
    const before = newState(museum, ['muscle', 'safecracker'], 'museum-1');
    const text = JSON.stringify(before);
    const action = { kind: 'move', thief: 'safecracker', path: ['E' as const] };
    const { state: after, events } = step(before, action);
    const broken = { ...after, crew: after.crew.map((t) => (t.kind === 'safecracker' ? { ...t, pos: { x: 2, y: 5 }, ap: 2 } : t)) };
    const rules = checkStep(before, text, action, broken, events, 2).map((v) => v.rule);
    expect(rules).toContain('terrain');
    expect(rules).toContain('ap');
    expect(checkStep(before, text, action, after, events, 2)).toEqual([]);
  });
});
