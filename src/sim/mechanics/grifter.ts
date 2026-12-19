// The Grifter (section 4). In staff disguise, guards and cameras ignore him.
// The disguise is off while he carries the target, ends for good once a
// guard or camera sees him carrying it, and ends when the alarm starts.
// Chat: an adjacent guard turns to face him at once and stays put, facing
// that way, through the next security phase. Chat needs the disguise. He
// cannot open anything locked, so he has no lock skills.
//
// What he scouts in disguise reaches the plan like any thief's sight
// (sight.ts), so nothing here is about the player's view.

import { adjacent, dirTo } from '../grid.ts';
import { register } from '../registry.ts';
import { ACTION_AP, MOVE } from '../tuning.ts';
import type { Dir, Point, State, Thief, ThiefKind } from '../types.ts';
import { guardAt } from '../world.ts';

declare module '../types.ts' {
  interface Thief {
    /** Seen carrying the target: the disguise is gone for good. Absent until then. */
    exposed?: true;
  }
  interface Guard {
    /** Chatted to on this turn: held facing the Grifter through its security phase. Absent otherwise. */
    chat?: { facing: Dir; turn: number };
  }
  interface EventKinds {
    chatted: { thief: ThiefKind; guard: string; at: Point };
    /** A guard or camera saw the Grifter carrying the target: no more disguise. */
    unmasked: { thief: ThiefKind; by: string; at: Point };
  }
}

/**
 * Why the Grifter's disguise is off now, or null while it works: the one home
 * for these reasons. concealed asks it with the full state, the card through
 * abilityChoices with the player's view, so it reads only fields both have.
 * Whoever unmasked him may be a watcher the crew has not seen, so that reason
 * names nobody.
 */
function disguiseOff(state: Pick<State, 'alarm' | 'target'>, thief: Thief): string | null {
  if (thief.exposed) return 'his cover is blown for good.';
  if (state.alarm) return 'the alarm is on.';
  if (state.target.holder === thief.kind) return 'carrying the piece.';
  return null;
}

/** True while guards and cameras ignore this thief: the Grifter, disguise on. */
function disguised(state: State, thief: Thief): boolean {
  return thief.kind === 'grifter' && disguiseOff(state, thief) === null;
}

register({
  id: 'grifter',
  thief: {
    kind: 'grifter',
    letter: 'G',
    name: 'Grifter',
    move: MOVE.grifter,
    heavy: 'slow',
    abilities: [{ key: 'disguise', label: 'Disguise', note: 'While disguised, guards and cameras ignore you.', off: disguiseOff }],
  },
  actions: [
    {
      kind: 'chat',
      label: 'Chat',
      note: 'An adjacent guard turns to you and stays put through the next security phase. Needs the disguise.',
      needs: 'stand next to a guard, in disguise.',
      cost: ACTION_AP,
      skill: true,
      thieves: ['grifter'],
      check(state, action, thief) {
        const g = action.at && guardAt(state, action.at);
        if (!g) return 'no guard there';
        if (!adjacent(g.pos, thief.pos)) return 'not next to the guard';
        if (!disguised(state, thief)) return 'the Grifter is out of disguise';
        return null;
      },
      apply(ctx, action, thief) {
        const g = guardAt(ctx.state, action.at!)!;
        const facing = dirTo(g.pos, thief.pos)!;
        g.chat = { facing, turn: ctx.state.turn };
        ctx.emit({ type: 'chatted', thief: thief.kind, guard: g.id, at: { ...g.pos } });
        if (g.facing !== facing) {
          g.facing = facing;
          ctx.emit({ type: 'guardTurned', guard: g.id, facing });
        }
      },
      options: (state, thief) =>
        state.guards
          .filter((g) => !g.subdued && adjacent(g.pos, thief.pos))
          .map((g) => ({ kind: 'chat', thief: thief.kind, at: { ...g.pos } })),
    },
  ],

  concealed: (state, thief) => disguised(state, thief),

  onSighting(ctx, { by, thief }) {
    const { state } = ctx;
    if (thief.kind !== 'grifter' || thief.exposed || state.alarm || state.target.holder !== thief.kind) return;
    thief.exposed = true;
    ctx.emit({ type: 'unmasked', thief: thief.kind, by, at: { ...thief.pos } });
  },

  // Hunters are never held: the disguise, and with it the chat, ends at the alarm.
  holds: (state, guard) => (!state.alarm && guard.chat?.turn === state.turn ? guard.chat.facing : null),

  // Runs before guard.ts (id order), so this turn's chats still hold; earlier ones are cleared.
  securityPhase(ctx) {
    for (const g of ctx.state.guards) if (g.chat && g.chat.turn < ctx.state.turn) delete g.chat;
  },
});
