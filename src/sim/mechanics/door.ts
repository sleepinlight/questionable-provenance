// Mechanical doors (3.1, section 5). Closed doors open for anyone who walks
// into them and close behind whoever passes, so a door is open exactly while
// someone stands in it. Closed doors block sight. Locked doors block everyone,
// guards included, until the Safecracker picks the lock (safecracker.ts) or
// the Muscle forces it (muscle.ts). Electronic doors are a separate mechanic.
//
// Map characters: + closed door, L locked door.

import { adjacent, same } from '../grid.ts';
import { fixture, register, type ActionDef } from '../registry.ts';
import type { Point, State } from '../types.ts';
import { fixtureOf } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    door: {
      locked: boolean;
      /** Forced open by the Muscle: the lock is broken, which is evidence (3.5). */
      forced: boolean;
    };
  }
  interface EventKinds {
    doorPicked: { thief: ThiefKind; at: Point };
    doorForced: { thief: ThiefKind; at: Point };
  }
}

/** True while a thief or a guard who is up stands in the doorway. */
export function doorOpen(state: State, at: Point): boolean {
  return state.crew.some((t) => same(t.pos, at)) || state.guards.some((g) => !g.subdued && same(g.pos, at));
}

/** Check shared by picking and forcing: a locked door next to the thief. */
export function lockedDoorNextTo(state: State, at: Point | undefined, from: Point): string | null {
  if (!at) return 'no door given';
  const door = fixtureOf(state, at, 'door');
  if (!door) return `no door at ${at.x},${at.y}`;
  if (!door.locked) return 'the door is not locked';
  if (!adjacent(at, from)) return 'not next to the door';
  return null;
}

/** One option per locked door next to the thief, for an action on doors. */
export function lockedDoorOptions(def: Pick<ActionDef, 'kind'>, state: State, thief: { kind: string; pos: Point }) {
  return state.fixtures
    .filter((f) => f.kind === 'door' && f.locked && adjacent(f.pos, thief.pos))
    .map((f) => ({ kind: def.kind, thief: thief.kind, at: { ...f.pos } }));
}

register({
  id: 'door',
  fixtures: [
    fixture({
      kind: 'door',
      glyphs: {
        '+': () => ({ locked: false, forced: false }),
        L: () => ({ locked: true, forced: false }),
      },
      glyph: (f) => (f.locked ? 'L' : f.forced ? 'F' : '+'),
      blocksMove: (_state, f) => f.locked,
      blocksSight: (state, f) => !doorOpen(state, f.pos),
    }),
  ],
});
