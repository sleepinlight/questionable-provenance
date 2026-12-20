// Invariants the fuzz checks after every step (SPEC.md section 10). The list is
// written from the rules in SPEC.md sections 3 and 4, alarm included (#6);
// INVARIANTS is the text the fuzz prints, and checkStep returns the id and a
// short detail for every rule a step breaks.

import { actionCost, actionDef, heistOver, allWatches, challengeFor, chebyshev, check, evidenceAt, hashValue, inVan, passable, same, sees, terrainAt, tuning } from '../sim/index.ts';
import type { Action, Point, SimEvent, State } from '../sim/index.ts';

export const INVARIANTS: Record<string, string> = {
  legal: 'step() accepts every action legalActions() offers, and check() agrees it is legal.',
  pure: 'step() leaves the state it was given unchanged.',
  terrain: 'No thief, no guard who is up and no night staff stands on a tile they cannot enter: wall, hedge, locked door, case, room feature; for guards and staff, the van.',
  overlap: 'No two thieves share a tile outside the van; no guard who is up and no night staff shares a tile with a thief, a guard who is up or other staff.',
  ap: 'AP stays between 0 and the per-turn allowance; every action but end and the free getaway run spends at least 1 AP, and only from the thief acting.',
  turn: 'end either ends the heist or advances the turn by exactly 1 and refills every AP; no other action changes the turn.',
  paths: 'Every walk (moved, guardMoved, npcMoved, dragged) goes one tile at a time from where the walker stood.',
  target: 'The target is in exactly one place: lying on a tile, or held by a thief in the crew (or by the arrested holder of a lost heist).',
  outcome: 'won only with the holder on a van tile and a won event; lost only with a lost event, after the holder or the last thief was arrested or the police arrived; a finished heist offers no actions.',
  detection: `Before the alarm, no guard sees a thief within ${tuning.CLOSE_LOOK} tiles unless a surprise startled it, a guard is startled only by a glimpse in this player phase and never past its security phase, and no guard or camera sees evidence (checked on every tile walked).`,
  alarm: 'The alarm never stops, and every guard who is up hunts while it runs. The night clock drops by 1 each turn until the alarm, which is on whenever the clock reaches 0; the police countdown drops by 1 each turn after.',
  arrest: 'A thief leaves the crew only with an arrested event: never before the alarm, never from a van tile, and by a hunting guard next to them or the police.',
  permanent: 'Subdued guards stay down, forced doors stay forced, doors standing open stay open until a thief closes them, opened or smashed cases stay open, unlocked doors stay unlocked, a guard that gave the benefit of the doubt never gives it again, arrested thieves stay arrested.',
  skills: 'A thief carrying the target uses no skill.',
  fumbles: 'Fumbles never change the AP an action costs; only an action fumbled past what a wired fixture forgives trips it, and then the alarm is on.',
  getaway: `The police arriving ends the heist, unless the chase is on and the holder of the target can run: then every thief outside the van is arrested or listed to run, the holder last and only those within ${tuning.GETAWAY_RANGE} tiles of the van; a run ends in the van, or, fumbled, in an arrest; the getaway ends the heist.`,
  ends: 'Every heist ends: won, or lost by the time the night clock and the police countdown have both run out, the getaway included.',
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
    if (thieves.has(key(t.pos)) && !inVan(state, t.pos)) out.push({ rule: 'overlap', detail: `two thieves on ${key(t.pos)}` });
    thieves.add(key(t.pos));
  }
  const guards = new Set<string>();
  for (const g of state.guards) {
    if (g.subdued) continue;
    if (!passable(state, g.pos, { type: 'guard', id: g.id })) out.push({ rule: 'terrain', detail: `guard ${g.id} on ${key(g.pos)}` });
    if (thieves.has(key(g.pos)) || guards.has(key(g.pos))) out.push({ rule: 'overlap', detail: `guard ${g.id} on an occupied ${key(g.pos)}` });
    guards.add(key(g.pos));
  }
  for (const n of state.npcs) {
    if (!passable(state, n.pos, { type: 'npc', id: n.id })) out.push({ rule: 'terrain', detail: `staff ${n.id} on ${key(n.pos)}` });
    if (thieves.has(key(n.pos)) || guards.has(key(n.pos))) out.push({ rule: 'overlap', detail: `staff ${n.id} on an occupied ${key(n.pos)}` });
    guards.add(key(n.pos));
  }
  const { at, holder } = state.target;
  if ((at === null) === (holder === null)) out.push({ rule: 'target', detail: `at ${JSON.stringify(at)}, holder ${holder}` });
  const heldByArrested = holder !== null && state.status === 'lost' && state.arrested.includes(holder);
  if (holder !== null && !heldByArrested && !state.crew.some((t) => t.kind === holder)) out.push({ rule: 'target', detail: `held by ${holder}, who is not in the crew` });
  if (state.status === 'playing' && !state.alarm) {
    const watches = allWatches(state);
    for (const g of state.guards) {
      if (g.subdued || g.startled) continue;
      for (const t of state.crew) {
        if (chebyshev(g.pos, t.pos) <= tuning.CLOSE_LOOK && sees(state, g.id, t, watches)) {
          out.push({ rule: 'detection', detail: `${g.id} sees ${t.kind} from within ${tuning.CLOSE_LOOK} tiles with no alarm` });
        }
      }
    }
    const evidence = evidenceAt(state);
    for (const w of watches) {
      for (const p of evidence) if (w.tiles.some((q) => same(q, p))) out.push({ rule: 'detection', detail: `${w.by} sees evidence on ${key(p)} with no alarm` });
    }
  }
  if (state.alarm) {
    for (const g of state.guards) if (!g.subdued && g.mode !== 'hunt') out.push({ rule: 'alarm', detail: `guard ${g.id} is up and not hunting` });
  } else if (state.clock <= 0 && state.status === 'playing') out.push({ rule: 'alarm', detail: 'the night clock is out and no alarm' });
  return out;
}

function vanTiles(state: State): Point[] {
  return state.map.terrain.flatMap((t, i) => (t === 'van' ? [{ x: i % state.map.width, y: Math.floor(i / state.map.width) }] : []));
}

function walks(e: SimEvent): { from: Point; path: Point[]; who: string } | null {
  if (e.type === 'moved') return { from: e.from, path: e.path, who: e.thief };
  if (e.type === 'guardMoved') return { from: e.from, path: e.path, who: e.guard };
  if (e.type === 'npcMoved') return { from: e.from, path: e.path, who: e.npc };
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

  // Mini-games (3.11).
  const c = challengeFor(before, action);
  const tripped = events.some((e) => e.type === 'alarm' && e.cause === 'wired fixture');
  const def = actionDef(action.kind);
  const actor = action.thief && before.crew.find((t) => t.kind === action.thief);
  const actorAfter = action.thief && after.crew.find((t) => t.kind === action.thief);
  const cost = def && actionCost(def, before, action);
  if (action.fumbles && def && actor && actorAfter && actorAfter.ap !== actor.ap - cost!) out.push({ rule: 'fumbles', detail: `${action.kind} with ${action.fumbles} fumbles spent ${actor.ap - actorAfter.ap} AP, not ${cost}` });
  const trips = !!c?.wired && (action.fumbles ?? 0) > c.forgiven;
  if (trips && !after.alarm) out.push({ rule: 'fumbles', detail: `${action.kind} fumbled ${action.fumbles} times on wired ${c!.fixture} and the alarm is off` });
  if (tripped && !trips) out.push({ rule: 'fumbles', detail: `${action.kind} tripped a wired fixture with ${action.fumbles ?? 0} fumbles` });

  // A startled guard (3.3 surprise) glimpsed in this step, or carries the startle within the player phase; a security phase ends it.
  for (const g of after.status === 'playing' ? after.guards : []) {
    if (!g.startled || events.some((e) => e.type === 'glimpsed' && e.by === g.id)) continue;
    const was = before.guards.find((b) => b.id === g.id);
    if (action.kind === 'end' || !was?.startled) out.push({ rule: 'detection', detail: `guard ${g.id} is startled with no glimpse${action.kind === 'end' ? ' after its security phase' : ''}` });
  }

  // The clocks.
  if (before.alarm && !after.alarm) out.push({ rule: 'alarm', detail: 'the alarm stopped' });
  if (action.kind === 'end' && after.status === 'playing') {
    if (!before.alarm && after.clock !== before.clock - 1) out.push({ rule: 'alarm', detail: `night clock went from ${before.clock} to ${after.clock}` });
    if (before.alarm && after.alarm!.police !== before.alarm.police - 1) out.push({ rule: 'alarm', detail: `police went from ${before.alarm.police} to ${after.alarm!.police}` });
  } else if (action.kind !== 'end' && after.clock !== before.clock) out.push({ rule: 'alarm', detail: `${action.kind} changed the night clock` });

  // Arrests.
  const arrests = events.filter((e) => e.type === 'arrested');
  for (const t of before.crew) {
    if (after.crew.some((a) => a.kind === t.kind)) continue;
    if (!arrests.some((e) => e.thief === t.kind)) out.push({ rule: 'arrest', detail: `${t.kind} left the crew with no arrest` });
  }
  for (const e of arrests) {
    if (!before.alarm && !after.alarm) out.push({ rule: 'arrest', detail: `${e.thief} arrested with no alarm` });
    if (terrainAt(after.map, e.at) === 'van') out.push({ rule: 'arrest', detail: `${e.thief} arrested in the van` });
    if (e.by !== 'police') {
      // The guard arrests from a tile it stood on during the step, not only where it stopped.
      const g = after.guards.find((x) => x.id === e.by);
      const stood = [g?.pos, ...events.flatMap((m) => (m.type === 'guardMoved' && m.guard === e.by ? [m.from, ...m.path] : []))];
      if (!g || g.mode !== 'hunt' || !stood.some((p) => p && Math.abs(p.x - e.at.x) + Math.abs(p.y - e.at.y) === 1)) {
        out.push({ rule: 'arrest', detail: `${e.thief} arrested by ${e.by}, not a hunting guard next to them` });
      }
    }
  }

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
      const spend = def ? Math.min(1, actionCost(def, before, action)) : 1;
      if (t.kind === action.thief ? t.ap > was.ap - spend : t.ap !== was.ap) {
        out.push({ rule: 'ap', detail: `${action.kind} by ${action.thief}: ${t.kind} went from ${was.ap} to ${t.ap} AP` });
      }
    }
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

  // The getaway (3.6).
  const police = events.some((e) => e.type === 'police');
  if (after.status === 'getaway' && !after.chase) out.push({ rule: 'getaway', detail: 'a getaway with the chase off' });
  if (police) {
    const runners = after.runners ?? [];
    for (const t of before.crew) {
      const now = after.crew.find((a) => a.kind === t.kind);
      if (now && inVan(after, now.pos)) continue;
      if (!after.chase || after.status !== 'getaway') {
        if (now && after.status !== 'won') out.push({ rule: 'getaway', detail: `${t.kind} free outside the van after the police` });
        continue;
      }
      const near = vanTiles(after).some((v) => Math.abs(v.x - t.pos.x) + Math.abs(v.y - t.pos.y) <= tuning.GETAWAY_RANGE);
      if (runners.includes(t.kind) ? !near : !!now) out.push({ rule: 'getaway', detail: `${t.kind} ${runners.includes(t.kind) ? 'runs from too far' : 'neither runs nor is arrested'}` });
    }
    if (after.status === 'getaway' && runners.at(-1) !== before.target.holder) out.push({ rule: 'getaway', detail: 'the holder of the target is not the last to run' });
  }
  if (before.status === 'getaway') {
    const now = after.crew.find((a) => a.kind === action.thief);
    const made = !action.fumbles;
    if (made ? !now || !inVan(after, now.pos) : !!now) out.push({ rule: 'getaway', detail: `${action.thief} ${made ? 'ran clean and is not in the van' : 'stumbled and is still free'}` });
    if (after.status === 'getaway' && (after.runners ?? []).length === 0) out.push({ rule: 'getaway', detail: 'the getaway goes on with nobody to run' });
  }

  // Outcome.
  const going = !heistOver(before);
  if (going && after.status === 'won') {
    const holder = after.crew.find((t) => t.kind === after.target.holder);
    if (!holder || terrainAt(after.map, holder.pos) !== 'van') out.push({ rule: 'outcome', detail: 'won without the holder on the van' });
    if (!events.some((e) => e.type === 'won')) out.push({ rule: 'outcome', detail: 'won with no won event' });
  }
  if (going && after.status === 'lost') {
    const lost = events.find((e) => e.type === 'lost');
    const holderGone = after.target.holder !== null && after.arrested.includes(after.target.holder);
    if (!lost) out.push({ rule: 'outcome', detail: 'lost with no lost event' });
    else if (lost.reason === 'police' ? !police && before.status !== 'getaway' : !holderGone && after.crew.length > 0) {
      out.push({ rule: 'outcome', detail: `lost (${lost.reason}) with the holder and some crew still free` });
    }
  }

  // Things that stay done.
  for (const g of before.guards) {
    const a = after.guards.find((x) => x.id === g.id);
    if (g.subdued && !a?.subdued) out.push({ rule: 'permanent', detail: `guard ${g.id} got up` });
    if (g.doubted && !a?.doubted) out.push({ rule: 'permanent', detail: `guard ${g.id} gave the benefit of the doubt again` });
  }
  if (before.arrested.some((k, i) => after.arrested[i] !== k)) out.push({ rule: 'permanent', detail: 'an arrest was undone' });
  for (const f of before.fixtures) {
    const a = after.fixtures.find((x) => x.id === f.id);
    if (!a) {
      out.push({ rule: 'permanent', detail: `fixture ${f.id} vanished` });
    } else if (f.kind === 'door' && a.kind === 'door') {
      if (f.forced && !a.forced) out.push({ rule: 'permanent', detail: `door ${f.id} is no longer forced` });
      if (!f.locked && a.locked) out.push({ rule: 'permanent', detail: `door ${f.id} locked again` });
      const closed = action.kind === 'close' && action.at?.x === f.pos.x && action.at?.y === f.pos.y;
      if (f.open && !a.open && !closed) out.push({ rule: 'permanent', detail: `door ${f.id} swung shut` });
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
