// What a thief can do now, as the player sees it: one entry per action the
// thief has, with its name, cost, loudness, the legal instances, and why
// there are none. The heist screen's clicks and the info card both render
// this, so an action registered by a mechanic appears in both with no other
// edit, and the reasons are written once, with the rule.
//
// It reads the player's view (SPEC.md 3.10): an instance aimed at a guard or
// fixture the crew does not know about is left out, so the interface never
// reveals what has not been seen.
//
// tileAnswer answers the heist screen's one question, "what does pointing at
// or clicking this tile do", from the same knowledge: moves, actions, travel
// orders, why nothing is possible, and the margin note. The screen renders it
// and never judges a tile itself (writing-code rules 5 and 6).

import { manhattan, same, walk } from './grid.ts';
import { moveOptions, reachOptions } from './preview.ts';
import { actionCost, actionDef, allActions, thiefDef, type ActionDef, type Challenge } from './registry.ts';
import { challengeFor, check, heistOver, step } from './step.ts';
import { travelRoute } from './travel.ts';
import type { Action, Dir, Point, State, Thief, ThiefKind } from './types.ts';
import { knownAt, knownState, playerView, type PlayerView } from './view.ts';
import { canEnter, moveRange } from './world.ts';

export interface ActionChoice {
  kind: string;
  label: string;
  note: string;
  /** The card's summary: the cheapest legal instance here, else the cheapest one the thief cannot afford, else the action's base cost. */
  cost: number;
  /** Paid again every turn to keep its effect going ("/T" on the card). */
  perTurn: boolean;
  /** Noise radius for a loud action, or null for a quiet one. */
  noise: number | null;
  /** Only some thieves have it: a skill row on the card rather than "anyone". */
  own: boolean;
  /** Skills cannot be used while carrying loot (3.8). */
  skill: boolean;
  /**
   * Legal instances the crew can know about now, each with its AP cost (instances can differ, such as the
   * target's case and another case) and the mini-game it opens (3.11), or null for none; the challenge's
   * note is the card's wiring line. Empty with no state.
   */
  actions: { action: Action; cost: number; challenge: Challenge | null }[];
  /** Instances the crew knows of that only AP or carrying the piece stop now, with their cost and why (#162). */
  blocked: { action: Action; cost: number; why: string }[];
  /** Why there is none now, or null when there is one or there is no heist. */
  why: string | null;
}

/**
 * Every action this thief has, in registry order. state is the heist now, or
 * null for a thief with no position (the crew-pick screen), when every action
 * is listed with no instances and no reason.
 */
export function actionChoices(state: State | null, kind: ThiefKind): ActionChoice[] {
  const thief = state?.crew.find((t) => t.kind === kind);
  const view = state && thief ? playerView(state) : null;
  const guards = new Set(view?.guards.map((g) => g.id));
  const fixtures = new Set(view?.fixtures.map((f) => f.id));
  const known = (a: Action): boolean => {
    if (!state || !view || !a.at) return true;
    const at = a.at;
    if (state.guards.some((g) => same(g.pos, at) && !guards.has(g.id))) return false;
    return !state.fixtures.some((f) => same(f.pos, at) && !fixtures.has(f.id));
  };
  return allActions()
    .filter((def) => !def.thieves || def.thieves.includes(kind))
    // The getaway's run is listed only during the getaway, so the card never shows it otherwise (3.6).
    .filter((def) => !def.getaway || state?.status === 'getaway')
    .map((def) => {
      const offered = state && thief ? def.options(state, thief).filter(known) : [];
      const actions = offered.filter((a) => check(state!, a) === null);
      // The cost shown is what it costs here: of a legal instance, else of the one the thief cannot afford.
      const shown = actions.length > 0 ? actions : offered;
      const cost = shown.length > 0 ? Math.min(...shown.map((a) => actionCost(def, state!, a))) : def.cost;
      const blocked =
        state && thief && state.status === 'playing'
          ? offered
              .filter((a) => !actions.includes(a))
              .flatMap((a) => {
                const c = actionCost(def, state, a);
                const reason = stoppedBy(state, thief.ap, kind, def, c);
                // Listed only when nothing else stops it, so a reason never stands in for one the crew cannot know.
                return reason && check(unhindered(knownState(state), kind, c, def.skill), a) === null ? [{ action: a, cost: c, why: reason }] : [];
              })
          : [];
      return {
        kind: def.kind,
        label: def.label,
        note: def.note,
        cost,
        perTurn: def.perTurn ?? false,
        noise: def.noise ?? null,
        own: def.thieves !== undefined,
        skill: def.skill,
        actions: actions.map((a) => ({ action: a, cost: actionCost(def, state!, a), challenge: challengeFor(state!, a) })),
        blocked,
        why: state && thief && actions.length === 0 ? why(state, thief.ap, kind, def, cost) : null,
      };
    });
}

/** Why nothing but the runs can be done during the getaway (3.6). */
const POLICE_HERE = 'the police are here: run for the van.';

function why(state: State, ap: number, kind: ThiefKind, def: ActionDef, cost: number): string {
  if (state.status === 'getaway') return def.getaway ? 'not their turn to run.' : POLICE_HERE;
  if (state.status !== 'playing') return 'the heist is over.';
  return stoppedBy(state, ap, kind, def, cost) ?? def.needs ?? 'nothing here to use it on.';
}

/** Why the thief cannot do this now that is about the thief, not the target: carrying the piece (3.8) or AP. */
function stoppedBy(state: State, ap: number, kind: ThiefKind, def: ActionDef, cost: number): string | null {
  if (def.skill && state.target.holder === kind) return 'not while carrying the piece.';
  if (ap < cost) return ap === 0 ? 'no AP left this turn.' : `needs ${cost} AP, ${ap} left.`;
  return null;
}

/** The state with this thief holding enough AP, and for a skill no piece, to ask whether only those stop an action. */
function unhindered(state: State, kind: ThiefKind, ap: number, skill: boolean): State {
  return {
    ...state,
    crew: state.crew.map((t) => (t.kind === kind ? { ...t, ap: Math.max(t.ap, ap) } : t)),
    target: skill && state.target.holder === kind ? { at: null, holder: null } : state.target,
  };
}

export interface AbilityChoice {
  key: string;
  label: string;
  note: string;
  /** Why it is off now, or null while it works or with no heist. */
  why: string | null;
}

/** The thief's always-on abilities and whether each works now, for the card. state null: no heist, nothing off. */
export function abilityChoices(state: State | null, kind: ThiefKind): AbilityChoice[] {
  const view = state ? playerView(state) : null;
  const thief = view?.crew.find((t) => t.kind === kind);
  return (thiefDef(kind).abilities ?? []).map((a) => ({
    key: a.key,
    label: a.label,
    note: a.note,
    why: view && thief ? (heistOver(view) ? 'the heist is over.' : view.status === 'getaway' ? POLICE_HERE : a.off(view, thief)) : null,
  }));
}

/** What one click on a tile does for the selected thief. */
export type TileClick =
  | {
      kind: 'act';
      action: Action;
      /** The hint, such as "move 3, 1 AP" or "pick lock, 2 AP, silent". */
      text: string;
      loud: boolean;
      /** For a move: the path it walks from where the thief stands, to draw. Null for any other action. */
      walk: { dirs: Dir[]; exposed: number; cost: number } | null;
      /** The mini-game this action opens before it happens (3.11), or null for none. */
      challenge: Challenge | null;
    }
  | { kind: 'travel'; text: string };

/** What pointing at or clicking a tile does, as the crew knows the museum. */
export interface TileAnswer {
  tile: Point;
  /** What the crew knows is on the tile: a guard in sight, a fixture, the piece; null for a bare tile. */
  name: string | null;
  left: TileClick | null;
  right: TileClick | null;
  /** Why a left click does nothing, when left is null and no action here is blocked: no AP, out of reach, or only a loud action. */
  why: string | null;
  /** Actions here the thief cannot do now, each with why, such as "Pick lock: needs 2 AP, 1 left." (#162), whatever the clicks do. */
  blocked: string[];
  /**
   * The margin note for the board: on a tile with an action, its name and
   * what each click does; else why nothing works there; else why the tile is
   * hidden from the watchers in view (3.3); else null.
   */
  note: string | null;
}

/**
 * What pointing at or clicking this tile does for this thief now. With no
 * thief selected (kind null) nothing is clickable, and the note is only why
 * the tile is hidden from the watchers in view (3.3), if it is.
 */
export function tileAnswer(state: State, kind: ThiefKind | null, tile: Point): TileAnswer {
  const p = kind ? plan(state, kind) : null;
  if (p) return answer(p, tile);
  const view = playerView(state);
  const note = view.covered.find((c) => same(c.at, tile))?.note ?? null;
  return { tile, name: tileName(view, tile), left: null, right: null, why: null, blocked: [], note };
}

/** Every tile where a click does something other than move, with its answer: the board's action marks. */
export function actionTiles(state: State, kind: ThiefKind): TileAnswer[] {
  const p = plan(state, kind);
  if (!p) return [];
  return [...p.acts.values()].filter((e) => e.actions.length > 0 || e.walked).map((e) => answer(p, e.tile));
}

interface Found {
  action: Action;
  text: string;
  loud: boolean;
  skill: boolean;
  challenge: Challenge | null;
}

interface TileActs {
  tile: Point;
  actions: Found[];
  /** An action that walks a path and ends here, such as a drag: a right click. */
  walked: Found | null;
  /** Why actions aimed here cannot be done now. */
  blocked: string[];
}

interface Plan {
  state: State;
  thief: Thief;
  view: PlayerView;
  known: State;
  acts: Map<string, TileActs>;
  moveCost: number;
}

const key = (p: Point) => `${p.x},${p.y}`;

function plan(state: State, kind: ThiefKind): Plan | null {
  const thief = state.crew.find((t) => t.kind === kind);
  if (!thief || state.status !== 'playing') return null;
  const view = playerView(state);
  const known = knownState(state);
  const choices = actionChoices(state, kind);
  const acts = new Map<string, TileActs>();
  const entry = (tile: Point) => {
    const e = acts.get(key(tile)) ?? { tile, actions: [], walked: null, blocked: [] };
    acts.set(key(tile), e);
    return e;
  };
  for (const c of choices) {
    if (c.kind === 'move') continue;
    const def = actionDef(c.kind)!;
    for (const { action, cost, challenge } of c.actions) {
      const where = lands(known, thief, action, cost, false);
      const found = { action, text: label(c, cost, where.there), loud: c.noise !== null, skill: c.skill, challenge };
      if (action.path) {
        const e = entry(where.tile);
        if (!e.walked || action.path.length < (e.walked.action.path?.length ?? 0)) e.walked = found;
      } else entry(where.tile).actions.push(found);
    }
    for (const b of c.blocked) entry(lands(known, thief, b.action, b.cost, c.skill).tile).blocked.push(`${def.label}: ${b.why}`);
  }
  const moveCost = choices.find((c) => c.kind === 'move')?.cost ?? actionDef('move')!.cost;
  return { state, thief, view, known, acts, moveCost };
}

/**
 * Where an action acts, and whether the thief ends there: its tile, the end
 * of its path, or where a dry run on what the crew knows says it acted, such
 * as taking the piece. step() is pure.
 */
function lands(known: State, thief: Thief, action: Action, cost: number, skill: boolean): { tile: Point; there: boolean } {
  if (action.path) return { tile: walk(thief.pos, action.path).at(-1) ?? thief.pos, there: true };
  // The same state blocked instances were judged on (unhindered), so a skill the piece stops runs here too.
  const r = step(unhindered(known, thief.kind, cost, skill), action);
  const tile = action.at ?? r.events.map((e) => ('at' in e ? (e.at as Point) : null)).find((p) => p) ?? thief.pos;
  const after = r.state.crew.find((t) => t.kind === thief.kind)?.pos;
  return { tile, there: !!after && !same(after, thief.pos) && same(after, tile) };
}

/** An action's hint: its name, "there" when it takes the thief onto the tile, its cost when not 1, and loud or silent. */
function label(c: ActionChoice, cost: number, there: boolean): string {
  const parts = [`${c.label.charAt(0).toLowerCase()}${c.label.slice(1)}${there ? ' there' : ''}`];
  if (cost !== 1) parts.push(`${cost} AP`);
  // A skill is a thief's quiet answer; say so, as loud answers say they are loud.
  if (c.noise !== null) parts.push('loud');
  else if (c.skill) parts.push('silent');
  return parts.join(', ');
}

const act = (f: Found): TileClick => ({ kind: 'act', action: f.action, text: f.text, loud: f.loud, walk: null, challenge: f.challenge });

const crossing = (exposed: number) => `${exposed} watched tile${exposed > 1 ? 's' : ''}: you will be seen`;

function answer(p: Plan, tile: Point): TileAnswer {
  const { state, thief, view, known } = p;
  const kind = thief.kind;
  const name = tileName(view, tile);
  const e = p.acts.get(key(tile));
  const moves = thief.ap >= p.moveCost ? moveOptions(state, kind) : [];
  const move = moves.find((o) => same(o.to, tile));

  // Quiet answers first, a thief's own skill before what anyone can do: a left
  // click does the first, a right click the second. Where a left click already
  // means something it keeps it and acting is a right click: your own tile
  // (stay selected), a tile you can move to (an unlocked door), a teammate
  // (select them). A loud action is never a left click.
  const actions = [...(e?.actions ?? [])].sort((a, b) => Number(a.loud) - Number(b.loud) || Number(!a.skill) - Number(!b.skill));
  const own = same(tile, thief.pos) || !!move || state.crew.some((t) => same(t.pos, tile));
  const leftAct = own || actions[0]?.loud ? null : (actions[0] ?? null);
  const rightAct = (leftAct ? actions[1] : actions[0]) ?? e?.walked ?? null;

  let left: TileClick | null = leftAct && act(leftAct);
  if (!left && move) {
    left = {
      kind: 'act',
      action: { kind: 'move', thief: kind, path: move.path },
      text: `move ${move.path.length}, ${p.moveCost} AP${move.exposed ? `. Crosses ${crossing(move.exposed)}` : ''}`,
      loud: false,
      walk: { dirs: move.path, exposed: move.exposed, cost: p.moveCost },
      challenge: null,
    };
  }
  // A tile two moves away this turn: the click makes the first move toward it, by the outline's own route.
  const far = !left ? reachOptions(state, kind).find((o) => same(o.to, tile) && o.moves > 1) : undefined;
  if (far) {
    left = {
      kind: 'act',
      action: { kind: 'move', thief: kind, path: far.first },
      text: `${far.moves} moves away: this click makes the first (move ${far.first.length}, ${p.moveCost} AP), then click again${far.exposed ? `. The way crosses ${crossing(far.exposed)}` : ''}`,
      loud: false,
      walk: { dirs: far.first, exposed: far.exposed, cost: p.moveCost },
      challenge: null,
    };
  }
  // A distant tile: a travel order (3.2), by a route that avoids watched tiles and closed doors the crew knows of.
  if (!left && !rightAct?.loud && !same(tile, thief.pos) && (travelRoute(known, kind, tile)?.length ?? 0) > 0) {
    left = { kind: 'travel', text: 'travel there over several turns; the rest wait. Stops when anything new shows' };
  }

  let why: string | null = null;
  let by: Point | null;
  const blocked = e?.blocked ?? [];
  if (!left && blocked.length === 0) {
    if (rightAct?.loud) why = 'Click: nothing.';
    else if (thief.ap < p.moveCost) why = `${thiefDef(kind).name} has no AP left. End the turn or pick another thief.`;
    else if ((by = inTheWay(p, tile))) why = `${cap(knownAt(view, by)!)} blocks ${thiefDef(kind).name}'s way.`;
    // A known guard, fixture or the piece within a move's tiles, such as a terminal beside the Hacker, is only
    // named: whether anyone could stand there only the full state could tell. Farther, it is out of reach whatever
    // it is. moveRange reads only who carries the piece and how heavy it is, which the crew knows.
    else if (name && manhattan(tile, thief.pos) <= moveRange(state, thief)) why = null;
    else why = `Out of ${thiefDef(kind).name}'s reach this move (${moveRange(state, thief)} tiles).`;
  }

  const right = rightAct && act(rightAct);
  const clicks = [left?.kind === 'act' && !left.walk && `click: ${left.text}`, right && `right-click: ${right.text}`].filter(Boolean);
  const cover = view.covered.find((c) => same(c.at, tile))?.note ?? null;
  const note = clicks.length > 0 || blocked.length > 0 ? [name, ...clicks, ...blocked].filter(Boolean).join('\n') : cover;
  return { tile, name, left, right, why, blocked, note };
}

/**
 * Where what the crew knows of keeps the thief from ending one move on the
 * tile stands, such as a lit laser line: the nearest known guard, night staff
 * or fixture within move range, off the tile itself, whose absence would let a
 * move end there. Null when nothing known does, such as when only walls are in
 * the way; what stands on the tile itself is only named, as the hint's first line.
 */
function inTheWay(p: Plan, tile: Point): Point | null {
  const { known, thief } = p;
  const range = moveRange(known, thief);
  if (manhattan(tile, thief.pos) > range) return null;
  const mover = { type: 'thief', kind: thief.kind } as const;
  const stands = [...known.fixtures, ...known.guards, ...known.npcs].map((x) => x.pos);
  const blockers = stands
    .filter((at, i) => stands.findIndex((q) => same(q, at)) === i && !same(at, tile) && manhattan(at, thief.pos) <= range && !canEnter(known, at, mover))
    .sort((a, b) => manhattan(a, thief.pos) - manhattan(b, thief.pos));
  const move = actionDef('move')!;
  for (const at of blockers) {
    const away = (x: { pos: Point }) => !same(x.pos, at);
    const without = { ...known, fixtures: known.fixtures.filter(away), guards: known.guards.filter(away), npcs: known.npcs.filter(away) };
    if (move.options(without, thief).some((a) => same(walk(thief.pos, a.path ?? []).at(-1) ?? thief.pos, tile))) return at;
  }
  return null;
}

const cap = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

/** What the crew knows is on a tile, for the first line of its hint, with the piece when it lies there. Null for a bare tile. */
function tileName(view: PlayerView, tile: Point): string | null {
  const what = knownAt(view, tile);
  const piece = view.target.at !== null && same(view.target.at, tile);
  if (!what) return piece ? 'The piece' : null;
  return `${cap(what)}${piece ? ', with the piece' : ''}`;
}
