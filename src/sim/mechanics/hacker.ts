// The Hacker (section 4) and her terminals. From next to a terminal she
// holds one device wired to it: she loops a camera (camera.ts), or opens or
// locks an electronic door (electronic-door.ts). From next to the security
// room terminal she watches every guard on the monitors (3.10). She holds one
// effect at a time; starting another ends the last.
//
// Effects last only while she stays put and pays 1 AP a turn (perTurn).
// Paying in a turn holds a device through that turn's security phase and the
// next player phase. A device lets go at the start of the first security phase
// she has not paid for, in its own mechanic's security phase, which runs
// before the guards walk. Everything lets go the moment she moves. The
// monitors show guards only in the turn she pays for, security phase
// included: they are knowledge, not a device, so they need no grace.
//
// Terminals are desks: nobody stands on them. Every terminal is wired to the
// alarm for the mini-game rules (3.11); the log-in mini-game is #73.
//
// Map characters: Y terminal, S security room terminal.
// Museum header line: wire <terminal x,y> <device x,y> [<device x,y> ...]

import { adjacent, parsePoint, same } from '../grid.ts';
import { fixture, register, type ActionDef } from '../registry.ts';
import { ACTION_AP, MOVE } from '../tuning.ts';
import type { Fixture, FixtureKind, Point, State, Thief, ThiefKind } from '../types.ts';
import { fixtureOf } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    terminal: {
      /** In the security room: shows every guard on the monitors. */
      security: boolean;
      /** Tiles of the devices wired to it. */
      wired: Point[];
    };
  }
  interface EventKinds {
    /** The Hacker took or renewed hold of a wired device. */
    deviceHeld: { thief: ThiefKind; at: Point };
    /** The Hacker watched the security monitors this turn. */
    monitorsWatched: { thief: ThiefKind; at: Point };
  }
}

/** Fields every device a terminal can hold carries. */
export interface Held {
  /** The turn the Hacker last paid to hold it, or 0 while nobody holds it. */
  hacked: number;
  /** A door's lock as it rests; while held, `locked` is the other way round. Absent on cameras. */
  resting?: boolean;
  locked?: boolean;
}

/** The device kind each holding action works on. The one list of what terminals control. */
const DEVICES: Record<string, FixtureKind> = { loop: 'camera', override: 'edoor' };

/** True while the Hacker holds this device. */
export function held(f: Held): boolean {
  return f.hacked > 0;
}

/**
 * Let go of a device whose hold was not paid for this turn. Each device
 * mechanic calls this for its own fixtures at the start of its security phase.
 * Returns true if the device let go.
 */
export function lapse(state: State, f: Held): boolean {
  if (f.hacked === 0 || f.hacked === state.turn) return false;
  letGo(f);
  return true;
}

/** A device goes back to how it rests. */
function letGo(f: Held): void {
  f.hacked = 0;
  if (f.resting !== undefined) f.locked = f.resting;
}

/** End every effect the Hacker holds, as when she moves or starts another. */
function release(state: State, keep?: Fixture): void {
  for (const f of state.fixtures) {
    if (f === keep || !Object.values(DEVICES).includes(f.kind)) continue;
    const d = f as Fixture & Held;
    if (d.hacked > 0) letGo(d);
  }
  state.monitors = 0;
}

/** Terminals next to this thief. */
function terminalsNextTo(state: State, from: Point) {
  return state.fixtures.filter((f) => f.kind === 'terminal' && adjacent(f.pos, from)) as Extract<Fixture, { kind: 'terminal' }>[];
}

/** An action that holds one device of `device` kind, wired to a terminal next to the Hacker. */
function holding(kind: string, label: string, note: string, needs: string): ActionDef {
  const device = DEVICES[kind]!;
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
    apply(ctx, action, thief) {
      const f = target(ctx.state, action.at)!;
      release(ctx.state, f);
      f.hacked = ctx.state.turn;
      if (f.resting !== undefined) f.locked = !f.resting;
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
  fixtures: [
    fixture({
      kind: 'terminal',
      glyphs: {
        Y: () => ({ security: false, wired: [] }),
        S: () => ({ security: true, wired: [] }),
      },
      glyph: (f) => (f.security ? 'q' : 'k'),
      blocksMove: () => true,
    }),
  ],
  parse: {
    wire(args, draft) {
      const [from = '', ...to] = args.split(/\s+/);
      const at = parsePoint(from);
      const terminal = draft.fixtures.find((f) => f.kind === 'terminal' && same(f.pos, at));
      if (!terminal || terminal.kind !== 'terminal') throw new Error(`wire: no terminal at ${from}`);
      if (to.length === 0) throw new Error(`wire ${from}: name at least one device`);
      for (const text of to) {
        const p = parsePoint(text);
        if (!draft.fixtures.some((f) => same(f.pos, p) && Object.values(DEVICES).includes(f.kind))) {
          throw new Error(`wire ${from}: no camera or electronic door at ${text}`);
        }
        terminal.wired.push(p);
      }
    },
  },
  // She works from the chair: every effect ends the moment she moves.
  onEnter(ctx, mover) {
    if (mover.type === 'thief' && mover.kind === 'hacker') release(ctx.state);
  },
  actions: [
    holding(
      'loop',
      'Loop camera',
      'Feed a camera wired to this terminal a recording, so it sees nothing. Holds while you stay.',
      'sit at a terminal wired to a camera.',
    ),
    holding(
      'override',
      'Override door',
      'Open a locked electronic door wired to this terminal, or lock an unlocked one. Holds while you stay.',
      'sit at a terminal wired to an electronic door.',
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
      apply(ctx, _action, thief) {
        release(ctx.state);
        ctx.state.monitors = ctx.state.turn;
        ctx.emit({ type: 'monitorsWatched', thief: thief.kind, at: { ...securityNextTo(ctx.state, thief)!.pos } });
      },
      options: (_state, thief) => [{ kind: 'monitors', thief: thief.kind }],
    },
  ],
});
