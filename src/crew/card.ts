// The selected-thief info card and the crew bar buttons (issue #25), ported
// from Andy's approved "Selected thief info card" mockup. Paper look: an
// off-white card with ink text, so it stands apart from the navy sheet.
//
// The card never decides a rule. Every action it lists, with its name, cost,
// loudness and why it is not possible now, comes from actionChoices() in the
// simulation; this file only adds icons and the skills the simulation has not
// built yet (roster.ts). Without a state, as on the crew-pick screen, nothing
// is shown as blocked.

import { abilityChoices, actionChoices, actionDef, heistOver, moveRange, tuning, type AbilityChoice, type ActionChoice, type State, type ThiefKind } from '../sim/index.ts';
import { thiefColour } from '../look/index.ts';
import { icon, WARN, WAVE, type IconName } from './icons.ts';
import { portrait } from './portrait.ts';
import { ABILITY_ICONS, ACTION_ICONS, CREW, FALLBACK_ICON, type PlannedSkill } from './roster.ts';
import './crew.css';

const { AP_PER_TURN, MOVE } = tuning;

/** The longest move range on the crew: the length of the move scale. */
const MOST_MOVE = Math.max(...Object.values(MOVE));

/** A thief's move range with no heist behind it, from the tuning file. */
export function baseMove(kind: ThiefKind): number {
  return MOVE[kind as keyof typeof MOVE] ?? 0;
}

/** The move scale: one dot per tile, out of the longest move on the crew. */
export function moveScale(move: number): string {
  return bars(move, MOST_MOVE, 'bars dots');
}

interface Tile {
  /** Which tile this is: the action kind, or a planned skill's kind or label. */
  key: string;
  icon: IconName;
  label: string;
  note: string;
  cost: number;
  /** Paid every turn, marked "/T". */
  perTurn: boolean;
  /** Always on: no cost and nothing to click. */
  passive: boolean;
  /** Noise radius for a loud action, or null. */
  noise: number | null;
  /** Why it is not possible now, or null. */
  why: string | null;
}

function fromChoice(c: ActionChoice): Tile {
  return { key: c.kind, icon: ACTION_ICONS[c.kind] ?? FALLBACK_ICON, label: c.label, note: c.note, cost: c.cost, perTurn: c.perTurn, passive: false, noise: c.noise, why: c.why };
}

function fromPlanned(p: PlannedSkill, state: State | null): Tile {
  const why = !state || p.kind === null ? null : heistOver(state) ? 'the heist is over.' : 'not in this build yet.';
  return { key: p.kind ?? p.label, icon: p.icon, label: p.label, note: p.note, cost: p.cost, perTurn: p.perTurn ?? false, passive: p.kind === null, noise: null, why };
}

function fromAbility(a: AbilityChoice): Tile {
  return { key: a.key, icon: ABILITY_ICONS[a.key] ?? FALLBACK_ICON, label: a.label, note: a.note, cost: 0, perTurn: false, passive: true, noise: null, why: a.why };
}

function tilesFor(kind: ThiefKind, state: State | null): { skills: Tile[]; anyone: Tile[] } {
  const choices = actionChoices(state, kind);
  const abilities = abilityChoices(state, kind).map(fromAbility);
  // A planned skill whose kind the simulation now registers is listed from the simulation instead.
  const planned = (CREW[kind]?.planned ?? []).filter((p) => p.kind === null || !actionDef(p.kind));
  return {
    skills: [...choices.filter((c) => c.own).map(fromChoice), ...abilities, ...planned.map((p) => fromPlanned(p, state))],
    anyone: choices.filter((c) => !c.own).map(fromChoice),
  };
}

function costText(t: Tile): string {
  if (t.passive) return t.why ? 'Off' : 'Always on';
  if (t.perTurn) return `${t.cost} AP every turn`;
  return `${t.cost} AP`;
}

function bars(on: number, of: number, className = 'bars'): string {
  return `<span class="${className}">${Array.from({ length: of }, (_, i) => `<i${i < on ? '' : ' class="off"'}></i>`).join('')}</span>`;
}

/** Text made safe inside a double-quoted HTML attribute. */
function attr(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function tileButton(t: Tile, pressed: boolean): string {
  const label = `${t.label}, ${costText(t)}${t.noise ? ', loud' : ''}${t.why ? ', not possible now' : ''}`;
  return (
    `<button type="button" class="card-tile${t.why ? ' off' : ''}" data-act="${t.key}" aria-pressed="${pressed}" aria-label="${label}">` +
    (t.noise ? `<span class="card-loud">${WAVE}</span>` : '') +
    `<span class="card-cost">${'<i></i>'.repeat(t.cost)}${t.perTurn ? '<b>/T</b>' : ''}</span>` +
    `${icon(t.icon)}${t.label}</button>`
  );
}

/**
 * The info card for one thief, as markup. state is the heist now, or null
 * for a card with no position (crew pick). act is the tile shown in the
 * detail strip; the thief's first skill when null or not on this card.
 */
export function infoCard(kind: ThiefKind, state: State | null, act: string | null): string {
  const who = CREW[kind];
  if (!who) return '';
  const { skills, anyone } = tilesFor(kind, state);
  const all = [...skills, ...anyone];
  const shown = all.find((t) => t.key === act) ?? all[0]!;
  const thief = state?.crew.find((t) => t.kind === kind);
  const ap = thief ? thief.ap : AP_PER_TURN;
  const move = state && thief ? moveRange(state, thief) : baseMove(kind);
  const group = (title: string, list: Tile[]) =>
    `<div class="card-group"><h4>${title}</h4><div class="card-tiles">${list.map((t) => tileButton(t, t === shown)).join('')}</div></div>`;
  return (
    `<div class="card-who">` +
    `<div class="card-bust">${portrait(kind, 'bust')}</div>` +
    `<div class="card-id">` +
    `<div class="card-name">${who.name}<span class="card-watch" title="${attr(who.watch)}" aria-label="${attr(who.watch)}">${WARN}</span></div>` +
    `<div class="card-role"><span class="card-chip" style="background:${thiefColour(kind)}"></span>${who.role}</div>` +
    `<div class="card-tag">${who.tagline}</div>` +
    `<dl class="card-stats">` +
    `<dt>AP</dt><dd>${bars(ap, AP_PER_TURN)}${thief ? `${ap} of ${AP_PER_TURN} left` : `${AP_PER_TURN} a turn`}</dd>` +
    `<dt>Move</dt><dd>${moveScale(move)}${move} tiles</dd>` +
    `</dl></div></div>` +
    `<div class="card-acts">` +
    group(who.role, skills) +
    group('Anyone', anyone) +
    `<div class="card-detail"><div class="card-head"><b>${shown.label}</b>` +
    `<span class="card-c${shown.noise ? ' loud' : ''}">${costText(shown)}${shown.noise ? `, loud (noise ${shown.noise})` : ''}</span>` +
    (shown.why ? `<span class="card-why">Not now: ${shown.why}</span>` : '') +
    `</div><span class="card-note" title="${attr(shown.note)}">${shown.note}</span></div>` +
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
