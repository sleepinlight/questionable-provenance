// Terminals and the devices wired to them (section 4, 3.11). A terminal is a
// desk nobody stands on; the security room's terminal also shows every guard
// (hacker.ts). A museum wires each terminal to devices with a header line. A
// device is any fixture that carries the Held fields: camera.ts and
// electronic-door.ts and laser.ts today, so a new device needs no edit here.
//
// Holding: the Hacker pays to hold a device through one security phase and
// the next player phase. A device lets go at the start of the first security
// phase nobody paid for, when its own mechanic calls lapse(). Hooks run in
// mechanic id order, and "camera" and "electronic-door" sort before "guard",
// so a lapsed device lets go before the guards walk; renaming either id
// changes that.
//
// Every terminal is wired to the alarm for the mini-game rules (3.11); the
// log-in mini-game is #73.
//
// Map characters: D terminal, S security room terminal.
// Museum header line: wire <terminal x,y> <device x,y> [<device x,y> ...]

import { adjacent, parsePoint, same } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import type { Fixture, Point, State } from '../types.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    terminal: {
      /** In the security room: shows every guard on the monitors. */
      security: boolean;
      /** Tiles of the devices wired to it. */
      wired: Point[];
    };
  }
}

/** Fields every device a terminal can hold carries. */
export interface Held {
  /** The turn the Hacker last paid to hold it, or 0 while nobody holds it. */
  hacked: number;
  /** A lock as it rests; while held, `locked` is the other way round. Only on devices with a lock. */
  resting?: boolean;
  locked?: boolean;
  /** A beam switched off: true exactly while held. Only on laser lines. */
  cut?: boolean;
}

type Terminal = Extract<Fixture, { kind: 'terminal' }>;

/** True if this fixture is a device a terminal can hold. */
export function isDevice(f: Fixture): f is Fixture & Held {
  return typeof (f as Partial<Held>).hacked === 'number';
}

/** True while the Hacker holds this device. */
export function held(f: Held): boolean {
  return f.hacked > 0;
}

/** Take or renew hold of a device this turn. */
export function hold(state: State, f: Held): void {
  f.hacked = state.turn;
  if (f.resting !== undefined) f.locked = !f.resting;
  if (f.cut !== undefined) f.cut = true;
}

/**
 * Let go of a device whose hold was not paid for this turn. Each device
 * mechanic calls this for its own fixtures at the start of its security
 * phase. Returns true if the device let go.
 */
export function lapse(state: State, f: Held): boolean {
  if (f.hacked === 0 || f.hacked === state.turn) return false;
  letGo(f);
  return true;
}

function letGo(f: Held): void {
  f.hacked = 0;
  if (f.resting !== undefined) f.locked = f.resting;
  if (f.cut !== undefined) f.cut = false;
}

/** Let go of every held device but `keep`, and switch the monitors off. */
export function release(state: State, keep?: Fixture): void {
  for (const f of state.fixtures) if (f !== keep && isDevice(f) && held(f)) letGo(f);
  state.monitors = 0;
}

/** Terminals next to this tile. */
export function terminalsNextTo(state: State, from: Point): Terminal[] {
  return state.fixtures.filter((f): f is Terminal => f.kind === 'terminal' && adjacent(f.pos, from));
}

register({
  id: 'terminal',
  fixtures: [
    fixture({
      kind: 'terminal',
      glyphs: {
        D: () => ({ security: false, wired: [] }),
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
      const terminal = draft.fixtures.find((f): f is Terminal => f.kind === 'terminal' && same(f.pos, at));
      if (!terminal) throw new Error(`wire: no terminal at ${from}`);
      if (to.length === 0) throw new Error(`wire ${from}: name at least one device`);
      for (const text of to) {
        const p = parsePoint(text);
        if (!draft.fixtures.some((f) => same(f.pos, p) && isDevice(f))) throw new Error(`wire ${from}: no device at ${text}`);
        terminal.wired.push(p);
      }
    },
  },
});
