// Display cases (section 5). A case is furniture: nobody stands on it. The
// target inside cannot be taken until the case is opened, silently by the
// Safecracker (safecracker.ts) or loudly by anyone who smashes it (3.4).
// A smashed case, or an open one with the target gone, is evidence (3.5),
// unless the Forger hung a fake in it (forger.ts).
//
// Map character: T, a closed case holding the target.

import { adjacent, same } from '../grid.ts';
import { fixture, register } from '../registry.ts';
import { ACTION_AP, NOISE, TARGET_WIRED } from '../tuning.ts';
import type { Point, State, ThiefKind } from '../types.ts';
import { fixtureOf } from '../world.ts';

declare module '../types.ts' {
  interface FixtureKinds {
    case: {
      open: boolean;
      /** Smashed cases are evidence (3.5). */
      smashed: boolean;
      /** The Forger's fake hangs here, so the case does not look empty. */
      fake: boolean;
    };
  }
  interface EventKinds {
    caseOpened: { thief: ThiefKind; at: Point };
    caseSmashed: { thief: ThiefKind; at: Point };
  }
}

/** True if the target lies on tile p now: the case there holds it. The one answer for its cost (#159) and its wiring (3.11). */
export function holdsTarget(state: State, p: Point): boolean {
  return state.target.at !== null && same(state.target.at, p);
}

/** Check shared by opening and smashing: a closed case next to the thief. */
export function closedCaseNextTo(state: State, at: Point | undefined, from: Point): string | null {
  if (!at) return 'no case given';
  const c = fixtureOf(state, at, 'case');
  if (!c) return `no case at ${at.x},${at.y}`;
  if (c.open || c.smashed) return 'the case is already open';
  if (!adjacent(at, from)) return 'not next to the case';
  return null;
}

export function closedCaseOptions(kind: string, state: State, thief: { kind: ThiefKind; pos: Point }) {
  return state.fixtures
    .filter((f) => f.kind === 'case' && !f.open && !f.smashed && adjacent(f.pos, thief.pos))
    .map((f) => ({ kind, thief: thief.kind, at: { ...f.pos } }));
}

register({
  id: 'display-case',
  fixtures: [
    fixture({
      kind: 'case',
      glyphs: {
        T: (draft, pos) => {
          if (draft.targetAt) throw new Error('museum has two targets');
          draft.targetAt = { ...pos };
          return { open: false, smashed: false, fake: false };
        },
      },
      glyph: (f) => (f.smashed ? 'X' : f.open ? 'O' : 'C'),
      name: () => 'display case',
      blocksMove: () => true,
      sealsTarget: (_state, f) => !f.open && !f.smashed,
      alarmWired: (state, f) => TARGET_WIRED && holdsTarget(state, f.pos),
    }),
  ],
  evidence: (state) =>
    state.fixtures
      .filter((f) => f.kind === 'case' && (f.smashed || (f.open && !f.fake && !holdsTarget(state, f.pos))))
      .map((f) => ({ ...f.pos })),
  actions: [
    {
      kind: 'smash',
      label: 'Smash',
      note: 'Break a display case open. Leaves evidence.',
      noise: NOISE.smash,
      needs: 'stand next to a closed display case.',
      cost: ACTION_AP,
      skill: false,
      check: (state, action, thief) => closedCaseNextTo(state, action.at, thief.pos),
      apply(ctx, action, thief) {
        const c = fixtureOf(ctx.state, action.at!, 'case')!;
        c.smashed = true;
        ctx.emit({ type: 'caseSmashed', thief: thief.kind, at: { ...c.pos } });
        ctx.noise({ at: { ...c.pos }, radius: NOISE.smash, cause: 'smash' });
      },
      options: (state, thief) => closedCaseOptions('smash', state, thief),
    },
  ],
});
