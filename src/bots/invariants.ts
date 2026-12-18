// Invariants the fuzz checks after every step (SPEC.md section 10). The list is
// written from the rules in SPEC.md sections 3 and 4 as they stand in Layer 1;
// INVARIANTS is the text the fuzz prints, and checkStep returns the id and a
// short detail for every rule a step breaks.

import { actionDef, allWatches, check, hashValue, passable, same, sharesTile, terrainAt } from '../sim/index.ts';
import type { Action, Point, SimEvent, State } from '../sim/index.ts';

export const INVARIANTS: Record<string, string> = {
  legal: 'step() accepts every action legalActions() offers, and check() agrees it is legal.',
  pure: 'step() leaves the state it was given unchanged.',
  terrain: 'No thief, and no guard who is up, stands on a tile they cannot enter: wall, hedge, locked door, case; for guards, the van.',
  overlap: 'No two thieves share a tile outside the van; no guard who is up shares a tile with a thief or another guard who is up.',
  ap: 'AP stays between 0 and the per-turn allowance; every action but end spends at least 1 AP, and only from the thief acting.',
  turn: 'end either ends the heist or advances the turn by exactly 1 and refills every AP; no other action changes the turn.',
  paths: 'Every walk (moved, guardMoved, dragged) goes one tile at a time from where the walker stood.',
  target: 'The target is in exactly one place: lying on a tile, or held by a thief in the crew.',
  outcome: 'won only with the holder on a van tile and a won event; lost only with a seen event; a finished heist offers no actions.',
  seen: 'While the heist is playing, no thief stands on a tile a guard watches (detection is checked on every tile walked).',
  permanent: 'Subdued guards stay down, forced doors stay forced, opened or smashed cases stay open, unlocked doors stay unlocked.',
  skills: 'A thief carrying the target uses no skill.',
  ends: 'Every heist ends: won, lost, or the turn cap that stands in for the night clock until issue #6.',
  determinism: 'Replaying the heist from its replay string gives the same final state hash.',
};

export interface Violation {
  rule: keyof typeof INVARIANTS;
  detail: string;
}

/** Hash of everything step() may change: the state without its shared map. */
export function stateHash(state: State): string {
  const { map: _map, ...rest } = state;
  return hashValue(rest);
}

const key = (p: Point) => `${p.x},${p.y}`;

/** Rules about one state on its own. fullAP is the per-turn allowance. */
export function checkState(state: State, fullAP: number): Violation[] {
  const out: Violation[] = [];
  const thieves = new Set<string>();
  for (const t of state.crew) {
    if (!passable(state, t.pos, { type: 'thief', kind: t.kind })) out.push({ rule: 'terrain', detail: `${t.kind} on ${key(t.pos)}` });
    if (t.ap < 0 || t.ap > fullAP) out.push({ rule: 'ap', detail: `${t.kind} has ${t.ap} AP` });
    if (thieves.has(key(t.pos)) && !sharesTile(state, t.pos)) out.push({ rule: 'overlap', detail: `two thieves on ${key(t.pos)}` });
    thieves.add(key(t.pos));
  }
  const guards = new Set<string>();
  for (const g of state.guards) {
    if (g.subdued) continue;
    if (!passable(state, g.pos, { type: 'guard', id: g.id })) out.push({ rule: 'terrain', detail: `guard ${g.id} on ${key(g.pos)}` });
    if (thieves.has(key(g.pos)) || guards.has(key(g.pos))) out.push({ rule: 'overlap', detail: `guard ${g.id} on an occupied ${key(g.pos)}` });
    guards.add(key(g.pos));
  }
  const { at, holder } = state.target;
  if ((at === null) === (holder === null)) out.push({ rule: 'target', detail: `at ${JSON.stringify(at)}, holder ${holder}` });
  if (holder !== null && !state.crew.some((t) => t.kind === holder)) out.push({ rule: 'target', detail: `held by ${holder}, who is not in the crew` });
  if (state.status === 'playing') {
    for (const w of allWatches(state)) {
      for (const t of state.crew) {
        if (w.tiles.some((p) => same(p, t.pos))) out.push({ rule: 'seen', detail: `${t.kind} on ${key(t.pos)} is watched by ${w.by}` });
      }
    }
  }
  return out;
}

function walks(e: SimEvent): { from: Point; path: Point[]; who: string } | null {
  if (e.type === 'moved') return { from: e.from, path: e.path, who: e.thief };
  if (e.type === 'guardMoved') return { from: e.from, path: e.path, who: e.guard };
  if (e.type === 'dragged') return { from: e.from, path: e.path, who: `body of ${e.guard}` };
  return null;
}

/**
 * Rules about one step: before, the action, and what step() returned.
 * beforeText is JSON.stringify(before) taken before calling step().
 */
export function checkStep(
  before: State,
  beforeText: string,
  action: Action,
  after: State,
  events: SimEvent[],
  fullAP: number,
): Violation[] {
  const out = checkState(after, fullAP);
  if (JSON.stringify(before) !== beforeText) out.push({ rule: 'pure', detail: `step changed its input on ${action.kind}` });

  // AP and turn.
  if (action.kind === 'end') {
    if (after.status === 'playing') {
      if (after.turn !== before.turn + 1) out.push({ rule: 'turn', detail: `end went from turn ${before.turn} to ${after.turn}` });
      if (after.crew.some((t) => t.ap !== fullAP)) out.push({ rule: 'turn', detail: 'end did not refill AP' });
    } else if (after.turn !== before.turn) out.push({ rule: 'turn', detail: 'the turn advanced on the step that ended the heist' });
  } else {
    if (after.turn !== before.turn) out.push({ rule: 'turn', detail: `${action.kind} changed the turn` });
    for (const t of after.crew) {
      const was = before.crew.find((b) => b.kind === t.kind)!;
      if (t.kind === action.thief ? t.ap > was.ap - 1 : t.ap !== was.ap) {
        out.push({ rule: 'ap', detail: `${action.kind} by ${action.thief}: ${t.kind} went from ${was.ap} to ${t.ap} AP` });
      }
    }
    const def = actionDef(action.kind);
    if (def?.skill && before.target.holder === action.thief) out.push({ rule: 'skills', detail: `${action.thief} used ${action.kind} while carrying` });
  }

  // Walks step one tile at a time.
  for (const e of events) {
    const w = walks(e);
    if (!w) continue;
    let p = w.from;
    for (const q of w.path) {
      if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) !== 1) {
        out.push({ rule: 'paths', detail: `${w.who} jumped from ${key(p)} to ${key(q)}` });
        break;
      }
      p = q;
    }
  }

  // Outcome.
  if (before.status === 'playing' && after.status === 'won') {
    const holder = after.crew.find((t) => t.kind === after.target.holder);
    if (!holder || terrainAt(after.map, holder.pos) !== 'van') out.push({ rule: 'outcome', detail: 'won without the holder on the van' });
    if (!events.some((e) => e.type === 'won')) out.push({ rule: 'outcome', detail: 'won with no won event' });
  }
  if (before.status === 'playing' && after.status === 'lost' && !events.some((e) => e.type === 'seen')) {
    out.push({ rule: 'outcome', detail: 'lost with no seen event' });
  }

  // Things that stay done.
  for (const g of before.guards) {
    if (g.subdued && !after.guards.find((a) => a.id === g.id)?.subdued) out.push({ rule: 'permanent', detail: `guard ${g.id} got up` });
  }
  for (const f of before.fixtures) {
    const a = after.fixtures.find((x) => x.id === f.id);
    if (!a) {
      out.push({ rule: 'permanent', detail: `fixture ${f.id} vanished` });
    } else if (f.kind === 'door' && a.kind === 'door') {
      if (f.forced && !a.forced) out.push({ rule: 'permanent', detail: `door ${f.id} is no longer forced` });
      if (!f.locked && a.locked) out.push({ rule: 'permanent', detail: `door ${f.id} locked again` });
    } else if (f.kind === 'case' && a.kind === 'case') {
      if ((f.open && !a.open) || (f.smashed && !a.smashed)) out.push({ rule: 'permanent', detail: `case ${f.id} closed again` });
    }
  }
  return out;
}

/** The legal rule for one offered action: check() must agree before step() is tried. */
export function checkOffered(state: State, action: Action): Violation[] {
  const why = check(state, action);
  return why === null ? [] : [{ rule: 'legal', detail: `offered ${JSON.stringify(action)} but check() says ${why}` }];
}
