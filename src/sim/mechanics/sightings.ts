// What a sighting leads to (SPEC.md 3.3, 3.6). The core finds every thief a
// guard or camera sees and emits seen; this mechanic decides the outcome.
// A guard within CLOSE_LOOK gets a close look and starts the alarm; further
// off, it glimpses once and walks over to look, and a second sighting starts
// the alarm. Up close, a guard the crew could not see a moment before is a
// surprise both ways: it glimpses instead and is startled, with no close look
// until its next security phase. A camera sends the nearest guard, using up that guard's glimpse.
// Under the alarm every hunting guard heads for the latest sighting.
// A new kind of watcher adds its own onSighting hook; the core does not change.

import { raiseAlarm } from '../alarm.ts';
import { chebyshev, manhattan } from '../grid.ts';
import { register } from '../registry.ts';
import { CLOSE_LOOK } from '../tuning.ts';
import type { Guard, Point, SimEvent, State } from '../types.ts';
import { pathWhere } from '../world.ts';

/** The guard who is up and nearest to p on foot, or null. Ties go to the first in state order. */
function nearestGuard(state: State, p: Point): Guard | null {
  let best: Guard | null = null;
  let bestLen = Infinity;
  for (const g of state.guards) {
    if (g.subdued) continue;
    const path = pathWhere(state, { type: 'guard', id: g.id }, g.pos, (q) => manhattan(q, p) <= 1);
    const len = path ? path.length : Infinity;
    if (len < bestLen) {
      best = g;
      bestLen = len;
    }
  }
  return best;
}

/** Send a guard to look where a thief was glimpsed, spending its one benefit of the doubt. */
function suspect(g: Guard, at: Point, emit: (e: SimEvent) => void): void {
  g.doubted = true;
  g.mode = 'investigate';
  g.investigate = { ...at };
  emit({ type: 'guardAlerted', guard: g.id, toward: { ...at } });
}

register({
  id: 'sightings',
  onSighting(ctx, { by, thief, fresh, surprise }) {
    const { state, emit } = ctx;
    // Only guards and cameras (watching fixtures) are security. Any other
    // watcher, such as night staff once they see (#52), handles its own sightings.
    const guard = state.guards.find((g) => g.id === by && !g.subdued);
    if (!guard && !state.fixtures.some((f) => f.id === by)) return;
    const at = { ...thief.pos };
    if (state.alarm) {
      for (const g of state.guards) if (g.mode === 'hunt' && !g.subdued) g.investigate = { ...at };
      return;
    }
    if (guard) {
      const close = chebyshev(guard.pos, thief.pos) <= CLOSE_LOOK;
      // Surprise cuts both ways (3.3): up close, a guard the crew could not see glimpses instead, and stays startled until its next security phase.
      if (close && !surprise && !guard.startled) raiseAlarm(state, emit, 'close look', by, at);
      else if (!fresh) return;
      else if (guard.doubted) raiseAlarm(state, emit, 'second sighting', by, at);
      else {
        emit({ type: 'glimpsed', thief: thief.kind, by, at });
        suspect(guard, at, emit);
        if (close) guard.startled = true;
      }
      return;
    }
    // A camera, which cannot walk over.
    if (!fresh) return;
    const sent = nearestGuard(state, at);
    if (!sent) return;
    if (sent.doubted) raiseAlarm(state, emit, 'camera', by, at);
    else suspect(sent, at, emit);
  },
});
