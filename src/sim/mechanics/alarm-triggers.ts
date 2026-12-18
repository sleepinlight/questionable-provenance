// The alarm's triggers that read the state alone (SPEC.md 3.2, 3.5, 3.6):
// a guard or camera sees evidence, or the night clock runs out and the day
// shift arrives. Sighting triggers live with sightings in step.ts. Every
// trigger starts the alarm through the same flow (alarm.ts).

import { same } from '../grid.ts';
import { register } from '../registry.ts';
import { evidenceAt } from '../world.ts';

register({
  id: 'alarm-triggers',
  alarmTrigger(state, watches) {
    const evidence = evidenceAt(state);
    for (const w of watches) {
      const at = evidence.find((p) => w.tiles.some((t) => same(t, p)));
      if (at) return { cause: 'evidence', by: w.by, at };
    }
    if (state.clock <= 0) return { cause: 'night clock', by: null, at: null };
    return null;
  },
});
