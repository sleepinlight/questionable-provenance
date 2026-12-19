// Laser lines (section 5): beams across the floor that light and go dark on a
// fixed cycle, toggling in the security phase (3.2). A thief who is not
// acrobatic (registry.ts) cannot step into a lit beam, so the answers are the
// Acrobat, who slips through, the Hacker, who switches a line off from a
// terminal it is wired to (cutLine, held as in terminal.ts), or
// timing the cycle. A beam that lights while such a thief stands in it trips
// the alarm (3.6). Guards walk through: the system knows its own staff.
//
// Each tile of a line is its own fixture, so the line's tiles share its cycle
// and its id (line). lit and left are kept up to date so views draw the
// timing straight from the fixture.
//
// Museum header line: laser <lit|dark> <on> <off> <x,y> [<x,y> ...]
// The line starts lit or dark with that whole phase to run, then stays lit
// for <on> turns and dark for <off> turns, round again.

import { parsePoint, same } from '../grid.ts';
import { fixture, register, thiefDef, type FixtureOf, type Mover } from '../registry.ts';
import type { Fixture, State } from '../types.ts';
import { terrainAt } from '../world.ts';
import { held, hold, lapse, type Held } from './terminal.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    laser: Held & {
      /** Id of the line's first tile, shared by every tile of the line. */
      line: string;
      /** The line runs along x (east-west) or y (north-south), for drawing the beam. */
      axis: 'x' | 'y';
      /** Turns lit, then turns dark, in one cycle. */
      on: number;
      off: number;
      lit: boolean;
      /** Turns left in the current phase, counting this one: 1 means it toggles in the next security phase. */
      left: number;
    };
  }
  interface EventKinds {
    /** A laser line lit or went dark in the security phase. */
    laserToggled: { line: string; lit: boolean };
  }
  interface AlarmCauses {
    laser: true;
  }
}

type Laser = FixtureOf<'laser'>;

/** True while the Hacker holds this line switched off at a terminal: dark whatever the cycle says. */
export function laserCut(f: Laser): boolean {
  return held(f);
}

/** True while this laser tile's beam is live: lit on its cycle and not switched off. */
export function laserLive(f: Laser): boolean {
  return f.lit && !laserCut(f);
}

/**
 * Switch off a whole laser line from a terminal (the Hacker): every tile of
 * the line is held together, so the beam is off end to end and comes back
 * end to end when the hold lapses or is released (terminal.ts).
 */
export function cutLine(state: State, f: Fixture): void {
  if (f.kind !== 'laser') return;
  for (const t of state.fixtures) if (t.kind === 'laser' && t.line === f.line) hold(state, t);
}

/** True if a lit beam stops this mover entering: only thieves who are not acrobatic, and not one already standing in it. */
function stops(state: State, f: Laser, mover: Mover): boolean {
  if (mover.type !== 'thief' || !laserLive(f) || thiefDef(mover.kind).acrobatic) return false;
  return !state.crew.some((t) => t.kind === mover.kind && same(t.pos, f.pos));
}

register({
  id: 'laser',
  fixtures: [
    fixture({
      kind: 'laser',
      glyphs: {},
      glyph: (f) => (laserLive(f) ? '!' : ';'),
      name: () => 'laser line',
      blocksMove: stops,
    }),
  ],
  parse: {
    laser(args, draft) {
      const [start = '', on = '', off = '', ...points] = args.split(/\s+/);
      if (start !== 'lit' && start !== 'dark') throw new Error(`laser must start lit or dark, not ${start}`);
      const cycle = { on: Number(on), off: Number(off) };
      if (!(cycle.on >= 1 && cycle.off >= 1)) throw new Error(`laser needs whole turns lit and dark, not ${on} ${off}`);
      if (points.length === 0) throw new Error('laser needs at least one tile');
      const tiles = points.map(parsePoint);
      const line = `laser-${tiles[0]!.x}-${tiles[0]!.y}`;
      const axis = tiles.every((p) => p.y === tiles[0]!.y) ? 'x' : 'y';
      for (const pos of tiles) {
        if (terrainAt(draft.map, pos) !== 'floor') throw new Error(`laser ${pos.x},${pos.y} is not on the floor`);
        if (draft.fixtures.some((f) => same(f.pos, pos))) throw new Error(`laser ${pos.x},${pos.y} is on another fixture`);
        const lit = start === 'lit';
        draft.fixtures.push({ id: `laser-${pos.x}-${pos.y}`, kind: 'laser', pos, line, axis, ...cycle, lit, left: lit ? cycle.on : cycle.off, hacked: 0 });
      }
    },
  },
  // Lasers toggle with the rest of security (3.2). Hooks run in mechanic id
  // order, so 'laser' after 'guard': beams change after the guards have
  // walked. Renaming either id changes that.
  // A cut nobody paid for this turn lapses here too, so the beam is back by
  // the end of the phase, before the alarm triggers are asked. The cycle keeps
  // running while a line is cut, as a looped camera keeps sweeping.
  securityPhase(ctx) {
    const toggled = new Map<string, boolean>();
    for (const f of ctx.state.fixtures) {
      if (f.kind !== 'laser') continue;
      lapse(ctx.state, f);
      f.left -= 1;
      if (f.left > 0) continue;
      f.lit = !f.lit;
      f.left = f.lit ? f.on : f.off;
      toggled.set(f.line, f.lit);
    }
    for (const [line, lit] of toggled) ctx.emit({ type: 'laserToggled', line, lit });
  },
  // A thief who is not acrobatic standing in a live beam trips the alarm.
  // Entering one is refused (blocksMove), so this is a beam lighting under them.
  alarmTrigger(state) {
    for (const f of state.fixtures) {
      if (f.kind !== 'laser' || !laserLive(f)) continue;
      const t = state.crew.find((c) => same(c.pos, f.pos));
      if (t && !thiefDef(t.kind).acrobatic) return { cause: 'laser', by: f.id, at: { ...f.pos }, chase: { ...f.pos } };
    }
    return null;
  },
});
