// Mini-games and wired fixtures (SPEC.md 3.11). Quiet skills open a short,
// skill-only mini-game; the heist screen plays it and sends the action with
// the number of fumbles before the win, so the rules never measure time.
//
// Some fixtures are wired to the alarm: Hacker terminals always, the
// target's display case on normal and hard. Each fixture's file says so in
// its FixtureDef.alarmWired; wiring is worked out, never stored. A wired
// fixture forgives FUMBLES_FORGIVEN fumbles in one attempt; one more trips
// it (step.ts marks it tripped and emits wireTripped), and this mechanic's
// alarmTrigger starts the alarm through the usual flow.
//
// Mechanic hooks build their challenge with challengeOn, so the level, the
// puzzle seed, the wiring and the card's wording are written once, here.

import { fixtureDef, register, type Challenge } from '../registry.ts';
import { hashValue } from '../rng.ts';
import { FUMBLES_FORGIVEN, MINIGAME_LEVEL } from '../tuning.ts';
import type { Fixture, Point, State, ThiefKind } from '../types.ts';

declare module '../types.ts' {
  interface AlarmCauses {
    'wired fixture': true;
  }
  interface EventKinds {
    /** A thief fumbled a wired fixture past what it forgives; the alarm follows. */
    /** what: the fixture as the crew knows it, such as "display case", or null. */
    wireTripped: { thief: ThiefKind; fixture: string; at: Point; what: string | null };
  }
}

/** True if this fixture is wired to the alarm (3.11). Each fixture's own file answers, through its FixtureDef.alarmWired; none means never, as for mechanical locks. */
export function alarmWired(state: State, f: Fixture): boolean {
  return fixtureDef(f.kind).alarmWired?.(state, f) ?? false;
}

/** True if this many fumbles on this challenge trip its fixture's wiring (3.11): the one home of the rule, for step and the overlay. */
export function wireTrips(c: Challenge, fumbles: number): boolean {
  return c.wired && fumbles > c.forgiven;
}

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth'];

/** The challenge of mini-game `game` played on fixture f, for a mechanic's challenge hook. */
export function challengeOn(state: State, game: string, f: Fixture): Challenge {
  const wired = alarmWired(state, f);
  return {
    game,
    level: MINIGAME_LEVEL,
    fixture: f.id,
    seed: hashValue([state.seed, f.id]),
    wired,
    forgiven: FUMBLES_FORGIVEN,
    note: wired
      ? `Wired: ${ORDINAL[FUMBLES_FORGIVEN] ?? `number ${FUMBLES_FORGIVEN + 1}`} fumble trips the alarm.`
      : 'Mini-game: a fumble costs only time.',
  };
}

register({
  id: 'wiring',
  alarmTrigger(state) {
    const f = state.fixtures.find((x) => x.tripped);
    return f ? { cause: 'wired fixture', by: null, at: { ...f.pos } } : null;
  },
});
