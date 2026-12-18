// What a thief can do now, as the player sees it: one entry per action the
// thief has, with its name, cost, loudness, the legal instances, and why
// there are none. The heist screen's clicks and the info card both render
// this, so an action registered by a mechanic appears in both with no other
// edit, and the reasons are written once, with the rule.
//
// It reads the player's view (SPEC.md 3.10): an instance aimed at a guard or
// fixture the crew does not know about is left out, so the interface never
// reveals what has not been seen.

import { actionCost, allActions, thiefDef, type ActionDef } from './registry.ts';
import { check } from './step.ts';
import type { Action, State, ThiefKind } from './types.ts';
import { playerView } from './view.ts';
import { same } from './grid.ts';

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
  /** Only some thieves have it: a skill row on the card rather than \"anyone\". */
  own: boolean;
  /** Skills cannot be used while carrying loot (3.8). */
  skill: boolean;
  /** Legal instances the crew can know about now. Empty with no state. */
  actions: Action[];
  /** AP each of actions costs, in the same order. Instances can differ, such as the target's case and another case. */
  costs: number[];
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
    .map((def) => {
      const offered = state && thief ? def.options(state, thief).filter(known) : [];
      const actions = offered.filter((a) => check(state!, a) === null);
      // The cost shown is what it costs here: of a legal instance, else of the one the thief cannot afford.
      const shown = actions.length > 0 ? actions : offered;
      const cost = shown.length > 0 ? Math.min(...shown.map((a) => actionCost(def, state!, a))) : def.cost;
      return {
        kind: def.kind,
        label: def.label,
        note: def.note,
        cost,
        perTurn: def.perTurn ?? false,
        noise: def.noise ?? null,
        own: def.thieves !== undefined,
        skill: def.skill,
        actions,
        costs: actions.map((a) => actionCost(def, state!, a)),
        why: state && thief && actions.length === 0 ? why(state, thief.ap, kind, def, cost) : null,
      };
    });
}

function why(state: State, ap: number, kind: ThiefKind, def: ActionDef, cost: number): string {
  if (state.status !== 'playing') return 'the heist is over.';
  if (def.skill && state.target.holder === kind) return 'not while carrying the piece.';
  if (ap < cost) return ap === 0 ? 'no AP left this turn.' : `needs ${cost} AP, ${ap} left.`;
  return def.needs ?? 'nothing here to use it on.';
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
    why: view && thief ? (view.status !== 'playing' ? 'the heist is over.' : a.off(view, thief)) : null,
  }));
}
