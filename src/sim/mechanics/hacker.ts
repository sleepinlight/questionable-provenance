// The Hacker (section 4). From next to a terminal (terminal.ts) she holds one
// device wired to it: she loops a camera (camera.ts), or opens or locks an
// electronic door (electronic-door.ts), or switches off a laser line
// (laser.ts). From next to the security room
// terminal she watches the monitors (3.10), which show every guard, and night
// staff too, since both go through guardInView. She holds one effect at a
// time; starting another ends the last.
//
// Effects last only while she stays put and pays 1 AP a turn (perTurn); how
// long a hold lasts is in terminal.ts. Everything lets go the moment she
// moves. The monitors show guards only in the turn she pays for, security
// phase included: they are knowledge, not a device, so they need no grace.
//
// Logging in (3.11): her first terminal action each time she sits down opens
// the "wires" mini-game on that terminal, which is always wired. Staying on,
// renewing a hold or switching to another device without moving, never asks
// again; moving stands her up.

import { same } from '../grid.ts';
import { register, type ActionDef } from '../registry.ts';
import { ACTION_AP, MOVE } from '../tuning.ts';
import type { Fixture, FixtureKind, Point, State, Thief, ThiefKind } from '../types.ts';
import { fixtureOf } from '../world.ts';
import { cutLine } from './laser.ts';
import { hold, release, terminalsNextTo, type Held } from './terminal.ts';
import { challengeOn } from './wiring.ts';

declare module '../types.ts' {
  interface Thief {
    /** The Hacker has worked a terminal since she last moved, so she is logged in. Absent otherwise. */
    seated?: true;
  }
  interface EventKinds {
    /** The Hacker took or renewed hold of a wired device. */
    deviceHeld: { thief: ThiefKind; at: Point };
    /** The Hacker watched the security monitors this turn. */
    monitorsWatched: { thief: ThiefKind; at: Point };
  }
}

/**
 * The log-in this terminal action opens (3.11): "wires" on the first terminal
 * next to her that `uses` accepts, or null once she is seated.
 */
function logIn(state: State, thief: Thief, uses: (t: Extract<Fixture, { kind: 'terminal' }>) => boolean) {
  const t = thief.seated ? undefined : terminalsNextTo(state, thief.pos).find(uses);
  return t ? challengeOn(state, 'wires', t) : null;
}

/**
 * The device kind each holding action works on, and how it is held: one
 * fixture, or a whole laser line through the rule laser.ts exports.
 */
const DEVICES: Record<string, { kind: FixtureKind; take: (state: State, f: Fixture & Held) => void }> = {
  loop: { kind: 'camera', take: hold },
  override: { kind: 'edoor', take: hold },
  cut: { kind: 'laser', take: cutLine },
};

/** An action that holds one device of `device` kind, wired to a terminal next to the Hacker. */
function holding(kind: string, label: string, note: string, needs: string): ActionDef {
  const { kind: device, take } = DEVICES[kind]!;
  const target = (state: State, at: Point | undefined) => (at ? (fixtureOf(state, at, device) as (Fixture & Held) | undefined) : undefined);
  return {
    kind,
    label,
    note,
    needs,
    cost: ACTION_AP,
    perTurn: true,
    skill: true,
    thieves: ['hacker'],
    check(state, action, thief) {
      const f = target(state, action.at);
      if (!f) return `no ${device} there`;
      if (!terminalsNextTo(state, thief.pos).some((t) => t.wired.some((p) => same(p, f.pos)))) return 'not at a terminal wired to it';
      if (f.hacked === state.turn) return 'already held this turn';
      return null;
    },
    challenge: (state, action, thief) => logIn(state, thief, (t) => t.wired.some((p) => same(p, action.at!))),
    apply(ctx, action, thief) {
      const f = target(ctx.state, action.at)!;
      release(ctx.state, f);
      take(ctx.state, f);
      thief.seated = true;
      ctx.emit({ type: 'deviceHeld', thief: thief.kind, at: { ...f.pos } });
    },
    options(state, thief) {
      const out: Point[] = [];
      for (const t of terminalsNextTo(state, thief.pos)) {
        for (const p of t.wired) if (!out.some((q) => same(q, p)) && target(state, p) && target(state, p)!.hacked !== state.turn) out.push(p);
      }
      return out.map((at) => ({ kind, thief: thief.kind, at: { ...at } }));
    },
  };
}

/** The security room terminal next to this thief, if any. */
function securityNextTo(state: State, thief: Thief) {
  return terminalsNextTo(state, thief.pos).find((t) => t.security);
}

register({
  id: 'hacker',
  thief: { kind: 'hacker', letter: 'H', name: 'Hacker', move: MOVE.hacker, heavy: 'slow' },
  // She works from the chair: every effect ends the moment she moves.
  onEnter(ctx, mover) {
    if (mover.type === 'thief' && mover.kind === 'hacker') {
      release(ctx.state);
      delete ctx.state.crew.find((t) => t.kind === 'hacker')!.seated;
    }
  },
  actions: [
    holding(
      'loop',
      'Loop camera',
      'Feed a camera wired to this terminal a recording, so it sees nothing. Lasts through next turn; pay again each turn to keep it, and it ends if you move.',
      'sit at a terminal wired to a camera.',
    ),
    holding(
      'override',
      'Override door',
      'Open a locked electronic door wired to this terminal, or lock an unlocked one. Lasts through next turn; pay again each turn to keep it, and it ends if you move.',
      'sit at a terminal wired to an electronic door.',
    ),
    holding(
      'cut',
      'Cut laser',
      'Cut a laser line wired to this terminal, end to end. Lasts through next turn; pay again each turn to keep it, and it ends if you move.',
      'sit at a terminal wired to a laser line.',
    ),
    {
      kind: 'monitors',
      label: 'Monitors',
      note: 'At the security room terminal: see every guard on the map this turn.',
      needs: 'sit at the security room terminal.',
      cost: ACTION_AP,
      perTurn: true,
      skill: true,
      thieves: ['hacker'],
      check(state, _action, thief) {
        if (!securityNextTo(state, thief)) return 'not at the security room terminal';
        if (state.monitors === state.turn) return 'already watching this turn';
        return null;
      },
      challenge: (state, _action, thief) => logIn(state, thief, (t) => t.security),
      apply(ctx, _action, thief) {
        release(ctx.state);
        ctx.state.monitors = ctx.state.turn;
        thief.seated = true;
        ctx.emit({ type: 'monitorsWatched', thief: thief.kind, at: { ...securityNextTo(ctx.state, thief)!.pos } });
      },
      options: (_state, thief) => [{ kind: 'monitors', thief: thief.kind }],
    },
  ],
});
