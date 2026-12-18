// Cameras (3.3, section 5). A camera on a post sees a 90 degree cone
// CAMERA_SIGHT tiles long, blocked like any sight (sightLine), and sweeps
// between two fixed facings, turning once every security phase. What a
// camera sighting leads to lives in sightings.ts: it sends the nearest guard
// to look. A camera that sees evidence starts the alarm (alarm-triggers.ts).
// The Hacker loops one from a terminal it is wired to (terminal.ts): a looped
// camera sees nothing but keeps sweeping, so it is where it should be when the
// loop ends. Nobody stands on the post.
//
// Map character: C. Museum header line: camera <x,y> <facing> [<facing>],
// the facing it starts with and the one it sweeps to. One facing is a fixed
// camera. Without a header line a camera faces south and stays there.

import { parsePoint, same } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import { CAMERA_SIGHT } from '../tuning.ts';
import type { Dir } from '../types.ts';
import { visibleCone } from '../world.ts';
import { held, lapse, type Held } from './terminal.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    camera: Held & {
      /** The facings it sweeps between, in order: one for a fixed camera. */
      sweep: Dir[];
      facing: Dir;
    };
  }
  interface EventKinds {
    /** A camera swept to its other facing. */
    cameraTurned: { camera: string; facing: Dir };
  }
}

const FACINGS = new Set<string>(['N', 'E', 'S', 'W']);

register({
  id: 'camera',
  fixtures: [
    fixture({
      kind: 'camera',
      glyphs: { C: () => ({ sweep: ['S'] as Dir[], facing: 'S' as Dir, hacked: 0 }) },
      glyph: (f) => (held(f) ? 'o' : 'c'),
      name: () => 'camera',
      blocksMove: () => true,
    }),
  ],
  parse: {
    camera(args, draft) {
      const [at = '', ...facings] = args.split(/\s+/);
      const p = parsePoint(at);
      const f = draft.fixtures.find((x) => x.kind === 'camera' && same(x.pos, p));
      if (!f || f.kind !== 'camera') throw new Error(`camera: no camera at ${at}`);
      if (facings.length < 1 || facings.length > 2 || facings.some((d) => !FACINGS.has(d))) {
        throw new Error(`camera ${at}: give one or two facings, N, E, S or W`);
      }
      f.sweep = facings as Dir[];
      f.facing = f.sweep[0]!;
    },
  },
  watches: (state) =>
    state.fixtures.flatMap((f) =>
      f.kind === 'camera' && !held(f) ? [{ by: f.id, tiles: visibleCone(state, f.pos, f.facing, CAMERA_SIGHT) }] : [],
    ),
  // Runs before the guards walk: hooks run in mechanic id order and "camera"
  // sorts before "guard", so renaming either changes this. A loop nobody paid
  // for is gone before anyone moves.
  securityPhase(ctx) {
    let changed = false;
    for (const f of ctx.state.fixtures) {
      if (f.kind !== 'camera') continue;
      if (lapse(ctx.state, f)) changed = true;
      const next = f.sweep[(f.sweep.indexOf(f.facing) + 1) % f.sweep.length]!;
      if (next === f.facing) continue;
      f.facing = next;
      changed = true;
      ctx.emit({ type: 'cameraTurned', camera: f.id, facing: next });
    }
    if (changed) ctx.sweep();
  },
});
