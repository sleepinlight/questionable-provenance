// The score of a won heist (3.9), with the parts the debrief lists.

import { policeHere } from './alarm.ts';
import { SCORE } from './tuning.ts';
import type { State } from './types.ts';
import { inVan } from './world.ts';

export interface Score {
  total: number;
  /** Each term of the sum, in order, for the debrief. */
  parts: { label: string; points: number }[];
}

/**
 * The score of a won heist, or null for one that is lost or still playing.
 * With the alarm running, thieves outside the van count as arrested (3.7).
 */
export function score(state: State): Score | null {
  if (state.status !== 'won') return null;
  const outside = state.alarm ? state.crew.filter((t) => !inVan(state, t.pos)).length : 0;
  const arrested = state.arrested.length + outside;
  const parts = [
    { label: 'Loot', points: SCORE.loot[state.map.target.weight] },
    { label: `${state.turn} turn${state.turn === 1 ? '' : 's'}`, points: -SCORE.perTurn * state.turn },
    ...(state.alarm ? [] : [{ label: 'Ghost: no alarm', points: SCORE.ghost }]),
    // The police arrived, so the win came by the getaway chase (3.6).
    ...(policeHere(state.alarm) ? [{ label: 'Getaway: police at the door', points: -SCORE.getaway }] : []),
    ...(arrested ? [{ label: `${arrested} arrested`, points: -SCORE.arrested * arrested }] : []),
  ];
  return { total: parts.reduce((sum, p) => sum + p.points, 0), parts };
}
