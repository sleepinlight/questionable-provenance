// Small museums for unit tests. Not loaded by the game.

import { parseMuseum } from './museum.ts';
import { newState } from './museum.ts';
import { step } from './step.ts';
import type { Action, Dir, SimEvent, State, ThiefKind } from './types.ts';

/**
 * A state from header lines and grid rows. Defaults: a light target, crew
 * Muscle, Safecracker and Forger (a full crew, section 4). The grid needs a T (the target's case) and enough
 * V tiles for the crew.
 */
export function setup(header: string[], grid: string[], crew: ThiefKind[] = ['muscle', 'safecracker', 'forger']): State {
  const text = ['target light Test | Nobody | 2026 | note', ...header, '---', ...grid].join('\n');
  return newState(parseMuseum('test', text), crew, 'test');
}

/** Put a thief somewhere directly, for tests that start mid-heist. */
export function put(state: State, kind: ThiefKind, x: number, y: number): State {
  const t = state.crew.find((c) => c.kind === kind);
  if (!t) throw new Error(`no ${kind}`);
  t.pos = { x, y };
  return state;
}

/** Run actions in order and return the final state with every event. */
export function run(state: State, actions: Action[]): { state: State; events: SimEvent[] } {
  const events: SimEvent[] = [];
  for (const a of actions) {
    const r = step(state, a);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

export const move = (thief: ThiefKind, path: string): Action => ({ kind: 'move', thief, path: [...path] as Dir[] });
export const end: Action = { kind: 'end' };
