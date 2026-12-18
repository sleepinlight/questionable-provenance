// Mechanical doors (3.1, section 5). Closed doors open for anyone who walks
// into them and close behind whoever passes, so a closed door is open while
// someone stands in it. Closed doors block sight. Locked doors block everyone,
// guards included, until the Safecracker picks the lock (safecracker.ts) or
// the Muscle forces it (muscle.ts). Electronic doors are a separate mechanic.
// A forced door is evidence (3.5). Any thief next to a closed door can peek
// through it (3.10). Gallery doors are flung open in the first security phase
// after the alarm starts, whatever started it (3.6), and stay open.
//
// Map characters: + closed door, G closed gallery door, L locked door.

import { adjacent, same } from '../grid.ts';
import { fixture, register, type ActionDef } from '../registry.ts';
import { PEEK_AP } from '../tuning.ts';
import type { Point, State } from '../types.ts';
import { fixtureOf } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    door: {
      locked: boolean;
      /** Forced open by the Muscle: the lock is broken, which is evidence (3.5). */
      forced: boolean;
      /** Between galleries: flung open once the alarm is on (3.6). */
      gallery: boolean;
      /** Standing open with nobody in it. Stays open. */
      open: boolean;
    };
  }
  interface EventKinds {
    doorPicked: { thief: ThiefKind; at: Point };
    doorForced: { thief: ThiefKind; at: Point };
    /** Guards flung a gallery door open because the alarm is on. */
    doorFlung: { at: Point };
    /** A thief looked through a closed door: the crew sees from the doorway until the turn ends. */
    peeked: { thief: ThiefKind; at: Point };
  }
}

/**
 * True while the door stands open, or a thief, a guard who is up, or night
 * staff stand in the doorway. Staff leave doors as they found them (Chaya,
 * #51): a closed door closes again behind them and an open one stays open,
 * so they never change `open`.
 */
export function doorOpen(state: State, at: Point): boolean {
  if (fixtureOf(state, at, 'door')?.open) return true;
  return (
    state.crew.some((t) => same(t.pos, at)) ||
    state.guards.some((g) => !g.subdued && same(g.pos, at)) ||
    state.npcs.some((n) => same(n.pos, at))
  );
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
        '+': () => ({ locked: false, forced: false, gallery: false, open: false }),
        G: () => ({ locked: false, forced: false, gallery: true, open: false }),
        L: () => ({ locked: true, forced: false, gallery: false, open: false }),
      },
      glyph: (f) => (f.locked ? 'L' : f.forced ? 'F' : f.open ? '/' : f.gallery ? 'G' : '+'),
      blocksMove: (_state, f) => f.locked,
      blocksSight: (state, f) => !doorOpen(state, f.pos),
    }),
  ],
  evidence: (state) => state.fixtures.filter((f) => f.kind === 'door' && f.forced).map((f) => ({ ...f.pos })),
  // Whatever started the alarm, guards fling the gallery doors open to hunt.
  // Runs before the guards' phase (mechanic id order), so they hunt through them.
  securityPhase(ctx) {
    if (!ctx.state.alarm) return;
    let flung = false;
    for (const f of ctx.state.fixtures) {
      if (f.kind !== 'door' || !f.gallery || f.open) continue;
      f.open = true;
      flung = true;
      ctx.emit({ type: 'doorFlung', at: { ...f.pos } });
    }
    // Guards now see through the open doorways.
    if (flung) ctx.sweep();
  },
  actions: [
    {
      // Look through a closed door next to the thief without opening it (3.10).
      // Seeing is the crew's knowledge, not a rule, so the peek only records
      // the doorway; sight.ts looks from there until the turn ends. It never
      // exposes the thief.
      kind: 'peek',
      label: 'Peek',
      note: 'Look through a closed door without opening it. Never exposes you.',
      needs: 'stand next to a closed door.',
      cost: PEEK_AP,
      skill: false,
      check(state, action, thief) {
        const door = action.at && fixtureOf(state, action.at, 'door');
        if (!door) return 'no door there';
        if (!adjacent(door.pos, thief.pos)) return 'not next to the door';
        if (doorOpen(state, door.pos)) return 'the door is open';
        if (state.peeks.some((p) => same(p, door.pos))) return 'already peeked through this turn';
        return null;
      },
      apply(ctx, action, thief) {
        ctx.state.peeks.push({ ...action.at! });
        ctx.emit({ type: 'peeked', thief: thief.kind, at: { ...action.at! } });
      },
      options: (state, thief) =>
        state.fixtures
          .filter((f) => f.kind === 'door' && adjacent(f.pos, thief.pos))
          .map((f) => ({ kind: 'peek', thief: thief.kind, at: { ...f.pos } })),
    },
  ],
});
