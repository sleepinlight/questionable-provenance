// Hand-made museums 2 and 3 (SPEC.md 6.1, issue #101): the fairness rules of
// the Room features design on every hand-made museum, and checked-in wins.

import { describe, expect, it } from 'vitest';
import { add, DIRS, same } from '../grid.ts';
import { decodeReplay } from '../replay.ts';
import { step } from '../step.ts';
import { newState } from '../museum.ts';
import type { Mover } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { passable, terrainAt } from '../world.ts';
import { handMadeIds, handMadeMuseum } from './index.ts';

/** Museum 2, front door: the Muscle forces it and crosses the colonnade between camera sweeps, the Grifter follows, the Muscle subdues the print room guard from behind and the Grifter smashes the case. */
export const MUSEUM_2_FRONT =
  'qp1~museum-2~AGM~Mmove.pWW_Mmove.pSSS_end_Mmove.pWWW_Mforce.a11-5_end_Gmove.pSSSW_Mmove.pSSS_Mmove.pSSS_end_Gmove.pWWWS_Mmove.pWWS_Mmove.pSEE_end_Gmove.pSSSS_Gmove.pSWWS_Mmove.pS_end_Gmove.pSEEE_Gmove.pSSSS_Mmove.pESS_Mmove.pSWS_end_Gmove.pWSSE_Gmove.pSSE_Mmove.pSEE_Msubdue.a13-19_end_Gsmash.a13-21_Gtake_end_Gmove.pNNWW_Gmove.pNNN_end_Gmove.pE_end_end_Gmove.pNNNW_Gmove.pWWN_end_end_Gmove.pNENN_Gmove.pNNEN_end_Gmove.pNNNN_Gmove.pEEE';

/** Museum 2, service door: the Safecracker picks it, the Muscle subdues the gallery guard and the print room guard, the Grifter smashes the case. */
export const MUSEUM_2_SERVICE =
  'qp1~museum-2~GMS~Smove.pEEES_Smove.pSS_end_Gmove.pEEEE_Gmove.pESS_Mmove.pEEE_Mmove.pSSS_Spick.a19-5_end_Gmove.pSSSS_Gmove.pSSSW_Mmove.pESS_Mmove.pSSS_end_Gmove.pWSSE_Gmove.pSEEE_Mmove.pSWW_end_Gmove.pEESS_Gmove.pSWWW_Mmove.pS_Msubdue.a17-12_end_Gmove.pWWWW_Gmove.pWWWW_Mmove.pSEE_Mmove.pEEE_end_Gmove.pWSSE_Gmove.pSSE_Mmove.pESS_Mmove.pSSW_end_Mmove.pWWW_Mmove.pWWW_end_Mmove.pWWW_Mmove.pWWS_end_Mmove.pSEE_Msubdue.a13-19_end_Gsmash.a13-21_Gtake_end_Gmove.pNNWW_Gmove.pNNNE_end_Gmove.pEEEE_Gmove.pEEEE_end_Gmove.pEEEN_Gmove.pNNWW_end_Gmove.pWWWW_Gmove.pNNNN_end_Gmove.pNNEE_Gmove.pNNNN_end_Gmove.pNWWW';

function play(text: string): State {
  const r = decodeReplay(text);
  let s = newState(handMadeMuseum(r.seed), r.crew, r.seed);
  for (const a of r.actions) s = step(s, a).state;
  return s;
}

const FEATURES = new Set(['tall', 'low', 'rope']);
const DOORS = new Set(['door', 'edoor']);

/** The museum's start with every door unlocked, so only walls and fixtures that never move stand in the way. */
function unlocked(id: string): State {
  const s = newState(handMadeMuseum(id), ['muscle', 'safecracker', 'forger'], id);
  for (const f of s.fixtures) {
    if (f.kind === 'door') f.locked = false;
    if (f.kind === 'edoor') f.resting = false;
  }
  return s;
}

/** Tiles a mover reaches from `from`, walking through every door. */
function reach(s: State, mover: Mover, from: Point): Set<string> {
  const key = (p: Point) => `${p.x},${p.y}`;
  const seen = new Set([key(from)]);
  const queue = [from];
  for (let p = queue.shift(); p; p = queue.shift()) {
    for (const d of DIRS) {
      const q = add(p, d);
      if (seen.has(key(q)) || !passable(s, q, mover)) continue;
      seen.add(key(q));
      queue.push(q);
    }
  }
  return seen;
}

describe('every hand-made museum keeps the Room features fairness rules', () => {
  it.each(handMadeIds)('%s has no room feature next to a door', (id) => {
    const s = unlocked(id);
    const doors = s.fixtures.filter((f) => DOORS.has(f.kind));
    const crowding = s.fixtures.filter((f) => FEATURES.has(f.kind) && doors.some((d) => DIRS.some((dir) => same(add(d.pos, dir), f.pos))));
    expect(crowding.map((f) => f.id)).toEqual([]);
  });

  it.each(handMadeIds)('%s lets thieves and guards reach every floor tile', (id) => {
    const s = unlocked(id);
    const street = s.crew[0]!.pos;
    const thief: Mover = { type: 'thief', kind: 'muscle' };
    // Guards never step on the van, so they start from the street beside it.
    const kerb = DIRS.map((d) => add(street, d)).find((p) => terrainAt(s.map, p) === 'street')!;
    const guard: Mover = { type: 'guard', id: s.guards[0]!.id };
    const byThief = reach(s, thief, street);
    const byGuard = reach(s, guard, kerb);
    const floor: string[] = [];
    for (let y = 0; y < s.map.height; y++) {
      for (let x = 0; x < s.map.width; x++) {
        const p = { x, y };
        if (terrainAt(s.map, p) === 'floor' && passable(s, p, thief)) floor.push(`${x},${y}`);
      }
    }
    expect(floor.filter((k) => !byThief.has(k) || !byGuard.has(k))).toEqual([]);
  });
});

describe('museum 2', () => {
  it('is won without the alarm through the front door, past the colonnade camera', () => {
    const s = play(MUSEUM_2_FRONT);
    expect([s.status, s.turn, s.alarm]).toEqual(['won', 15, null]);
  });

  it('is won without the alarm through the service door', () => {
    const s = play(MUSEUM_2_SERVICE);
    expect([s.status, s.turn, s.alarm]).toEqual(['won', 17, null]);
  });
});
