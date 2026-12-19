// A mechanic registered from outside the core adds a map character, a
// fixture, an action and a thief, with no edit to core files. Vitest runs each
// test file in its own module scope, so this registration stays here.

import { describe, expect, it } from 'vitest';
import { adjacent } from './grid.ts';
import { fixture, register } from './registry.ts';
import { decodeReplay, encodeReplay } from './replay.ts';
import { actionChoices } from './choices.ts';
import { check, legalActions, step } from './step.ts';
import { setup } from './test-helpers.ts';
import { renderText } from './text.ts';

declare module './types.ts' {
  interface FixtureKinds {
    bell: { rung: boolean };
  }
  interface EventKinds {
    bellRung: { at: Point };
  }
}

register({
  id: 'zz-test-bell',
  thief: { kind: 'bellringer', letter: 'B', name: 'Bellringer', move: 4, heavy: 'slow' },
  fixtures: [
    fixture({
      kind: 'bell',
      glyphs: { '@': () => ({ rung: false }) },
      glyph: (f) => (f.rung ? '!' : '@'),
      name: () => 'bell',
      blocksMove: () => true,
    }),
  ],
  actions: [
    {
      kind: 'ring',
      label: 'Ring',
      note: 'Ring the bell.',
      cost: 1,
      skill: true,
      thieves: ['bellringer'],
      check: (state, action, thief) =>
        state.fixtures.some((f) => f.kind === 'bell' && action.at && f.pos.x === action.at.x && f.pos.y === action.at.y && adjacent(f.pos, thief.pos))
          ? null
          : 'no bell there',
      apply(ctx, action) {
        const bell = ctx.state.fixtures.find((f) => f.kind === 'bell')!;
        bell.rung = true;
        ctx.emit({ type: 'bellRung', at: { ...action.at! } });
      },
      options: (state, thief) =>
        state.fixtures.filter((f) => f.kind === 'bell' && adjacent(f.pos, thief.pos)).map((f) => ({ kind: 'ring', thief: thief.kind, at: f.pos })),
    },
  ],
});

describe('the mechanics registry', () => {
  it('takes a new thief, fixture and action without core edits', () => {
    const s = setup([], ['VV=====', '@,,,,,T'], ['bellringer', 'muscle']);
    expect(renderText(s, { rulers: false }).split('\n')[2]).toBe('@,,,,,C');
    expect(legalActions(s)).toContainEqual({ kind: 'ring', thief: 'bellringer', at: { x: 0, y: 1 } });
    expect(check(s, { kind: 'ring', thief: 'muscle', at: { x: 0, y: 1 } })).toMatch(/Muscle cannot ring/);
    const r = step(s, { kind: 'ring', thief: 'bellringer', at: { x: 0, y: 1 } });
    expect(r.events).toEqual([{ type: 'bellRung', at: { x: 0, y: 1 } }]);
    const replay = encodeReplay({ seed: 'x', crew: ['bellringer'], actions: [{ kind: 'ring', thief: 'bellringer', at: { x: 0, y: 1 } }] });
    expect(replay).toBe('qp1~x~B~Bring.a0-1');
    expect(decodeReplay(replay).actions[0]).toEqual({ kind: 'ring', thief: 'bellringer', at: { x: 0, y: 1 } });
  });

  it('lists a new action for the interface with its label, cost and reason, with no other edit', () => {
    const s = setup([], ['VV=====', '@,,,,,T'], ['bellringer', 'muscle']);
    const ring = actionChoices(s, 'bellringer').find((c) => c.kind === 'ring')!;
    expect(ring).toMatchObject({ label: 'Ring', cost: 1, own: true, noise: null, why: null });
    expect(ring.actions.map((a) => a.action)).toEqual([{ kind: 'ring', thief: 'bellringer', at: { x: 0, y: 1 } }]);
    expect(actionChoices(s, 'muscle').some((c) => c.kind === 'ring')).toBe(false);
    const away = step(s, { kind: 'move', thief: 'bellringer', path: ['E', 'E', 'S'] }).state;
    expect(actionChoices(away, 'bellringer').find((c) => c.kind === 'ring')).toMatchObject({ actions: [], why: 'nothing here to use it on.' });
    expect(actionChoices(null, 'bellringer').find((c) => c.kind === 'ring')).toMatchObject({ actions: [], why: null });
  });

  it('refuses a second claim on a map character, action or letter', () => {
    expect(() => register({ id: 'zz-dup-glyph', fixtures: [fixture({ kind: 'bell', glyphs: { '@': () => ({ rung: false }) }, glyph: () => '@', name: () => 'bell' })] })).toThrow(/character @/);
    expect(() => register({ id: 'zz-dup-action', actions: [{ kind: 'move', label: 'Move', note: '', cost: 1, skill: false, check: () => null, apply: () => {}, options: () => [] }] })).toThrow(/action move/);
    expect(() => register({ id: 'zz-dup-letter', thief: { kind: 'other', letter: 'M', name: 'Other', move: 4, heavy: 'slow' } })).toThrow(/letter M/);
  });
});
