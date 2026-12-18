// The selected-thief info card and the crew bar buttons (issue #25), ported
// from Andy's approved "Selected thief info card" mockup. Paper look: an
// off-white card with ink text, so it stands apart from the navy sheet.
//
// The card never decides a rule. Costs come from the simulation's action
// definitions (which read src/sim/tuning.ts), move ranges from the tuning
// file, and whether an action is possible from legalActions(). Without a
// state, as on the crew-pick screen, the card shows no blocked actions.

import { actionDef, legalActions, moveRange, type ActionDef, type State, type Thief, type ThiefKind } from '../sim/index.ts';
import { AP_PER_TURN, MOVE } from '../sim/tuning.ts';
import { thiefColour } from '../ui/palette.ts';
import { icon, WARN, WAVE, type IconName } from './icons.ts';
import { portrait } from './portrait.ts';
import { ANYONE, CREW, type CardAction } from './roster.ts';
import './crew.css';

/** The longest move range on the crew: the length of the move scale. */
const MOST_MOVE = Math.max(...Object.values(MOVE));

interface Tile {
  action: CardAction;
  cost: number;
  /** Why it is not possible now, or null. */
  why: string | null;
}

function tilesFor(kind: ThiefKind, state: State | null): { skills: Tile[]; anyone: Tile[] } {
  const thief = state?.crew.find((t) => t.kind === kind);
  const legal = state && thief ? new Set(legalActions(state).filter((a) => a.thief === kind).map((a) => a.kind)) : null;
  const tile = (action: CardAction): Tile => {
    const def = action.sim ? actionDef(action.sim) : undefined;
    const cost = def?.cost ?? action.cost;
    return { action, cost, why: state && thief && legal ? blocked(state, thief, action, def, cost, legal) : null };
  };
  return { skills: (CREW[kind]?.skills ?? []).map(tile), anyone: ANYONE.map(tile) };
}

/** The reason the simulation offers no such action for this thief now. */
function blocked(state: State, thief: Thief, a: CardAction, def: ActionDef | undefined, cost: number, legal: Set<string>): string | null {
  if (!a.sim || legal.has(a.sim)) return null;
  if (state.status !== 'playing') return 'the heist is over.';
  if (!def) return 'not in this build yet.';
  if (def.skill && state.target.holder === thief.kind) return 'not while carrying the piece.';
  if (thief.ap < cost) return thief.ap === 0 ? 'no AP left this turn.' : `needs ${cost} AP, ${thief.ap} left.`;
  return a.needs ?? 'nothing here to use it on.';
}

function costText(t: Tile): string {
  if (t.action.sim === null) return 'Always on';
  if (t.action.perTurn) return `${t.cost} AP every turn`;
  return `${t.cost} AP`;
}

function bars(on: number, of: number, className = 'bars'): string {
  return `<span class="${className}">${Array.from({ length: of }, (_, i) => `<i${i < on ? '' : ' class="off"'}></i>`).join('')}</span>`;
}

function tileButton(t: Tile, pressed: boolean): string {
  const a = t.action;
  const label = `${a.label}, ${costText(t)}${a.noise ? ', loud' : ''}${t.why ? ', not possible now' : ''}`;
  return (
    `<button type="button" class="card-tile${t.why ? ' off' : ''}" data-act="${a.icon}" aria-pressed="${pressed}" aria-label="${label}">` +
    (a.noise ? `<span class="card-loud">${WAVE}</span>` : '') +
    `<span class="card-cost">${'<i></i>'.repeat(t.cost)}${a.perTurn ? '<b>/T</b>' : ''}</span>` +
    `${icon(a.icon)}${a.label}</button>`
  );
}

/**
 * The info card for one thief, as markup. state is the heist now, or null
 * for a card with no position (crew pick). act is the tile shown in the
 * detail strip; the thief's first skill when null or not on this card.
 */
export function infoCard(kind: ThiefKind, state: State | null, act: IconName | null): string {
  const who = CREW[kind];
  if (!who) return '';
  const { skills, anyone } = tilesFor(kind, state);
  const all = [...skills, ...anyone];
  const shown = all.find((t) => t.action.icon === act) ?? all[0]!;
  const thief = state?.crew.find((t) => t.kind === kind);
  const ap = thief ? thief.ap : AP_PER_TURN;
  const move = state && thief ? moveRange(state, thief) : (MOVE[kind as keyof typeof MOVE] ?? 0);
  const a = shown.action;
  const group = (title: string, list: Tile[]) =>
    `<div class="card-group"><h4>${title}</h4><div class="card-tiles">${list.map((t) => tileButton(t, t === shown)).join('')}</div></div>`;
  return (
    `<div class="card-who">` +
    `<div class="card-bust">${portrait(kind, 'bust')}</div>` +
    `<div class="card-id">` +
    `<div class="card-name">${who.name}</div>` +
    `<div class="card-role"><span class="card-chip" style="background:${thiefColour(kind)}"></span>${who.role}</div>` +
    `<div class="card-tag">${who.tagline}</div>` +
    `<dl class="card-stats">` +
    `<dt>AP</dt><dd>${bars(ap, AP_PER_TURN)}${thief ? `${ap} of ${AP_PER_TURN} left` : `${AP_PER_TURN} a turn`}</dd>` +
    `<dt>Move</dt><dd>${bars(move, MOST_MOVE, 'bars dots')}${move} tiles</dd>` +
    `</dl></div></div>` +
    `<div class="card-acts">` +
    group(who.role, skills) +
    group('Anyone', anyone) +
    `<div class="card-detail"><div class="card-head"><b>${a.label}</b>` +
    `<span class="card-c${a.noise ? ' loud' : ''}">${costText(shown)}${a.noise ? `, loud (noise ${a.noise})` : ''}</span>` +
    (shown.why ? `<span class="card-why">Not now: ${shown.why}</span>` : '') +
    `</div><span>${a.note}</span></div>` +
    `<div class="card-watch">${WARN}<span>${who.watch}</span></div>` +
    `</div>`
  );
}

/** One crew bar button: mini figure, role and AP. data-thief names the thief. */
export function crewButton(kind: ThiefKind, key: number, ap: number, selected: boolean, holding: boolean): string {
  const who = CREW[kind];
  const role = who?.role ?? kind;
  return (
    `<button type="button" class="crew-button${ap === 0 ? ' spent' : ''}" data-thief="${kind}" aria-pressed="${selected}" aria-label="${key} ${role}, ${ap} AP${holding ? ', holding the piece' : ''}">` +
    `<span class="crew-mini">${portrait(kind, 'mini')}</span>` +
    `<span class="crew-name"><kbd>${key}</kbd> ${role}</span>` +
    (holding ? `<span class="crew-holding" title="Holding the piece"></span>` : '') +
    `${bars(ap, AP_PER_TURN)}</button>`
  );
}
