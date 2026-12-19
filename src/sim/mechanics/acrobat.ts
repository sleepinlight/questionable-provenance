// The Acrobat (section 4): moves 5, slips through lit laser lines and steps
// over low room features (the acrobatic capability, read by those fixtures),
// crawls through the vents from one opening to another on the same duct
// (vent.ts), and climbs at a climb point to drop in through its skylight, or
// back out (skylight.ts). Cannot carry heavy loot at all (3.8).
//
// Crawling and climbing are ways of moving, not skills, so she may carry the
// painting through a vent or up to the roof: 3.8 only bars vents to thieves
// slowed by heavy loot, which she can never carry.

import { same } from '../grid.ts';
import { register, type ActionDef } from '../registry.ts';
import { ACTION_AP, MOVE } from '../tuning.ts';
import type { Point, State, Thief, ThiefKind } from '../types.ts';
import { canEnter, tileTaken } from '../world.ts';
import { climbTo } from './skylight.ts';
import { ventExits } from './vent.ts';

declare module '../types.ts' {
  interface EventKinds {
    /** The Acrobat crawled through a duct from one vent opening to another. */
    crawled: { thief: ThiefKind; from: Point; to: Point };
    /** The Acrobat climbed from a climb point down through its skylight, or back out. */
    climbed: { thief: ThiefKind; from: Point; to: Point };
  }
}

/** Why the thief cannot come out at `to`: as for the end of a move, nobody in the way and no other thief there outside the van. */
function blockedAt(state: State, thief: Thief, to: Point): string | null {
  if (!canEnter(state, to, { type: 'thief', kind: thief.kind })) return 'someone or something is in the way';
  if (tileTaken(state, to, thief.kind)) return 'another thief is there';
  return null;
}

/** An action that takes the thief from where she stands to one of `ends(state, here)` in one go. */
function hop(def: Pick<ActionDef, 'kind' | 'label' | 'note' | 'needs'>, ends: (state: State, from: Point) => Point[], event: 'crawled' | 'climbed'): ActionDef {
  return {
    ...def,
    cost: ACTION_AP,
    skill: false,
    thieves: ['acrobat'],
    check(state, action, thief) {
      const to = ends(state, thief.pos);
      if (to.length === 0) return def.needs ?? 'not here';
      if (!action.at || !to.some((p) => same(p, action.at!))) return `no way through to ${action.at ? `${action.at.x},${action.at.y}` : 'nowhere'}`;
      return blockedAt(state, thief, action.at);
    },
    apply(ctx, action, thief) {
      const from = { ...thief.pos };
      thief.pos = { ...action.at! };
      ctx.emit({ type: event, thief: thief.kind, from, to: { ...thief.pos } });
    },
    options: (state, thief) => ends(state, thief.pos).map((at) => ({ kind: def.kind, thief: thief.kind, at })),
  };
}

register({
  id: 'acrobat',
  thief: { kind: 'acrobat', letter: 'A', name: 'Acrobat', move: MOVE.acrobat, heavy: 'none', acrobatic: true },
  actions: [
    hop(
      {
        kind: 'crawl',
        label: 'Crawl',
        note: 'Crawl through the duct to another vent opening on it.',
        needs: 'stand on a vent opening.',
      },
      ventExits,
      'crawled',
    ),
    hop(
      {
        kind: 'climb',
        label: 'Climb',
        note: 'Climb a marked climb point and drop in through its skylight, or climb back out.',
        needs: 'stand on a climb point or under a skylight.',
      },
      (state, from) => {
        const to = climbTo(state, from);
        return to ? [to] : [];
      },
      'climbed',
    ),
  ],
});
