// The heist screen (SPEC.md section 7): the board, a crew bar with AP, the
// turn counter, the next-turn toggle (3.3), end turn and undo. This file owns
// the rules of input: it turns hovers and clicks into the overlay and into
// actions for step(), and hands the board view only what it should draw.
//
// URL: ?replay=<replay> loads a heist and plays its actions; otherwise
// ?seed=<museum> and ?crew=<letters> (a full crew, picked on the case-the-joint screen) start a
// new one. After every action the address bar holds the replay so far, so a
// reload resumes and any heist can be shared as one link.

import type { BoardInput, BoardOverlay, BoardView, CreateBoardView } from '../board-view.ts';
import {
  actionChoices,
  allThieves,
  check,
  decodeReplay,
  encodeReplay,
  fixtureName,
  inVan,
  moveOptions,
  moveRange,
  reachOptions,
  newState,
  nextTurn,
  playerView,
  renderText,
  same,
  step,
  thiefDef,
  travel,
  travelRoute,
  walk,
  type PlayerView,
  type Action,
  type Point,
  type SimEvent,
  type ReachOption,
  type State,
  type ThiefKind,
} from '../sim/index.ts';
import { crewButton, infoCard } from '../crew/index.ts';
import { thiefColour } from '../look/index.ts';
import { showDebrief } from './debrief.ts';
import { museumFor } from './seeds.ts';
import './heist.css';

export interface HeistOptions {
  params: URLSearchParams;
  createView: CreateBoardView;
}

declare global {
  interface Window {
    /** Test hook: the heist as text (SPEC.md section 10) and as a replay string. */
    heist?: { text(): string; replay(): string };
  }
}

interface Entry {
  state: State;
  action: Action | null;
  events: SimEvent[];
}

/** An action a click on a tile can do, with its margin-note label. */
interface TileAction {
  action: Action;
  label: string;
  loud: boolean;
}

interface TileChoice {
  tile: Point;
  left: TileAction | null;
  right: TileAction | null;
}

/** Starts the heist screen in root; returns a function that takes it down. */
export function startHeist(root: HTMLElement, options: HeistOptions): () => void {
  const loaded = load(options.params);
  if ('error' in loaded) {
    // A link that cannot start (an old two-thief replay, no crew picked) still leads back to picking a crew.
    const box = root.appendChild(el('div', 'heist-error', `This heist cannot start: ${loaded.error.replace(/\.$/, '')}.`));
    const seed = pickerSeed(options.params);
    const museum = seed === null ? null : museumFor(seed);
    if (seed !== null && museum) {
      const back = new URLSearchParams({ seed });
      if (options.params.get('view')) back.set('view', options.params.get('view')!);
      const link = box.appendChild(el('a', 'heist-error-link', `Pick a crew for ${museum.map.name}`));
      link.setAttribute('href', `?${back}`);
    }
    return () => root.replaceChildren();
  }
  const heist = new Heist(root, options, loaded.history, loaded.note);
  return () => heist.destroy();
}

/** The seed a failed link meant: the replay's, else ?seed, or null when it names none. */
function pickerSeed(params: URLSearchParams): string | null {
  try {
    const text = params.get('replay');
    if (text) return decodeReplay(text).seed;
  } catch {
    // An unreadable replay names no museum.
  }
  return params.get('seed');
}

function load(params: URLSearchParams): { history: Entry[]; note: string } | { error: string } {
  try {
    const text = params.get('replay');
    if (text) {
      const replay = decodeReplay(text);
      const museum = museumFor(replay.seed);
      if (!museum) return { error: `No museum for the seed ${replay.seed}.` };
      const history: Entry[] = [{ state: newState(museum, replay.crew, replay.seed), action: null, events: [] }];
      for (const [i, action] of replay.actions.entries()) {
        const state = history[history.length - 1]!.state;
        const why = check(state, action);
        if (why) return { history, note: `Replay stopped at action ${i + 1}: ${why}.` };
        const r = step(state, action);
        history.push({ state: r.state, action, events: r.events });
      }
      return { history, note: `Replay loaded: ${replay.actions.length} actions.` };
    }
    // The crew always comes from the case-the-joint screen: no default crew.
    const seed = params.get('seed') ?? '';
    const museum = museumFor(seed);
    if (!museum) return { error: `No museum for the seed "${seed}".` };
    const letters = params.get('crew');
    if (!letters) return { error: 'No crew picked. Case the joint first.' };
    const crew = [...letters].map((letter) => {
      const def = allThieves().find((t) => t.letter === letter.toUpperCase());
      if (!def) throw new Error(`No thief with the letter ${letter}.`);
      return def.kind;
    });
    return { history: [{ state: newState(museum, crew, seed), action: null, events: [] }], note: '' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

class Heist {
  private readonly view: BoardView;
  private readonly el: Record<'top' | 'crew' | 'info' | 'click' | 'log' | 'banner' | 'forecast' | 'undo' | 'end' | 'message' | 'cardToggle', HTMLElement>;
  private selected: ThiefKind | null;
  private hover: Point | null = null;
  private forecast = false;
  private busy = false;
  private log: string[] = [];
  /** The info card tile shown in its detail strip (an action kind or planned skill), or null for the first skill. */
  private cardAct: string | null = null;
  /** Markup last written to the crew bar and card, so a hover elsewhere does not rebuild them. */
  private drawn = { crew: '', info: '' };
  /** Saved settings: the card's open or hidden state, and the debrief's scores and collection. */
  private readonly store = siteStore();
  /** Whether the info card is shown (C hides it). */
  private cardOpen = savedCardOpen(this.store);
  private choiceCache: { state: State; thief: ThiefKind; choices: TileChoice[] } | null = null;
  private reachCache: { state: State; thief: ThiefKind; options: ReachOption[] } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly opts: HeistOptions,
    private readonly history: Entry[],
    note: string,
  ) {
    this.loaded = history.length;
    const screen = el('div', 'heist');
    const board = el('div', 'heist-board');
    const top = el('header', 'heist-top');
    const side = el('aside', 'heist-side');
    const dock = el('footer', 'heist-dock');
    const crew = el('div', 'crew-bar');
    const info = el('section', 'info-card');
    info.setAttribute('aria-label', 'Selected thief');
    const cardToggle = el('button', 'heist-card-toggle');
    cardToggle.type = 'button';
    dock.append(crew, info, cardToggle);
    const click = el('div', 'heist-click');
    const log = el('ol', 'heist-log');
    const message = el('div', 'heist-message');
    const banner = el('div', 'heist-banner');
    const forecast = button('Next turn: off', 'N');
    const undo = button('Undo move', 'Z');
    const end = button('End turn', 'Enter');
    end.classList.add('heist-end');
    side.append(
      banner,
      legend(),
      el('h3', 'heist-h', 'A click will'),
      click,
      el('div', 'heist-buttons'),
      el('h3', 'heist-h', 'Last turn'),
      log,
    );
    side.querySelector('.heist-buttons')!.append(forecast, undo, end);
    screen.append(board, top, side, dock, message);
    root.append(screen);
    this.el = { top, crew, info, click, log, banner, forecast, undo, end, message, cardToggle };
    screen.dataset.busy = 'false';
    message.hidden = true;

    this.view = opts.createView(board);
    this.view.onInput((input) => this.input(input));
    this.view.show(playerView(this.state));
    this.selected = this.state.crew.find((t) => t.ap > 0)?.kind ?? null;

    forecast.addEventListener('click', () => this.toggleForecast());
    undo.addEventListener('click', () => this.undo());
    end.addEventListener('click', () => void this.act({ kind: 'end' }));
    cardToggle.addEventListener('click', () => this.toggleCard());
    crew.addEventListener('click', (e) => {
      const kind = (e.target as Element).closest<HTMLElement>('[data-thief]')?.dataset.thief;
      if (kind && !this.busy) this.select(kind);
    });
    // Pointing at or clicking a tile explains it in the detail strip.
    const showAct = (e: Event) => {
      const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (!act || act === this.cardAct) return;
      this.cardAct = act;
      this.refresh();
      if (e.type === 'click') info.querySelector<HTMLElement>(`[data-act="${act}"]`)?.focus();
    };
    info.addEventListener('click', showAct);
    info.addEventListener('pointerover', showAct);
    window.addEventListener('keydown', this.onKey);
    window.heist = { text: () => renderText(this.state), replay: () => this.replay() };
    if (note) this.say(note);
    this.refresh();
  }

  private readonly onKey = (e: KeyboardEvent): void => this.key(e);
  /**
   * How many history entries came from the address: a heist that ends within them was replayed, not played.
   * Undo lowers it, so an action played after undoing into the loaded ones counts as played here.
   */
  private loaded: number;
  /** Takes down the debrief once the heist ends. */
  private closeDebrief: (() => void) | null = null;

  /** Take the screen down: the board view, the key listener and the test hook. */
  destroy(): void {
    window.removeEventListener('keydown', this.onKey);
    this.closeDebrief?.();
    this.view.destroy();
    delete window.heist;
    this.root.replaceChildren();
  }

  private get state(): State {
    return this.history[this.history.length - 1]!.state;
  }

  // ---- input ------------------------------------------------------------

  private input(input: BoardInput): void {
    if (input.type === 'hover') {
      this.hover = input.tile && inMap(this.state, input.tile) ? input.tile : null;
      this.refresh();
      return;
    }
    if (this.busy) {
      this.view.skip();
      return;
    }
    if (this.state.status !== 'playing' || !inMap(this.state, input.tile)) return;
    const what = this.clickAt(input.tile, input.button);
    if (what.kind === 'select') this.select(what.thief);
    else if (what.kind === 'act') void this.act(what.action);
    else if (what.kind === 'travel') void this.travel(what.thief, input.tile);
    else if (what.why) this.say(what.why);
  }

  /** What a click on this tile would do now: the single source for the click note and the click itself. */
  private clickAt(
    tile: Point,
    button: 'left' | 'right',
  ):
    | { kind: 'select'; thief: ThiefKind }
    | { kind: 'act'; action: Action; text: string }
    | { kind: 'travel'; thief: ThiefKind; text: string }
    | { kind: 'none'; why: string } {
    const state = this.state;
    const choice = this.choices().find((c) => same(c.tile, tile));
    const pick = choice && (button === 'left' ? choice.left : choice.right);
    if (pick) return { kind: 'act', action: pick.action, text: pick.label };
    // A move wins over selecting whoever stands there: thieves share van
    // tiles, and the carrier must be able to walk into an occupied one.
    const sel = this.selectedThief();
    const cost = sel && this.moveCost(sel.kind);
    const option = button === 'left' && sel && sel.ap >= 1 ? this.moves().find((o) => same(o.to, tile)) : undefined;
    if (sel && option) {
      return {
        kind: 'act',
        action: { kind: 'move', thief: sel.kind, path: option.path },
        text: option.exposed
          ? `move ${option.path.length}, ${cost} AP. Crosses ${option.exposed} watched tile${option.exposed > 1 ? 's' : ''}: you will be seen`
          : `move ${option.path.length}, ${cost} AP`,
      };
    }
    // A tile two moves away this turn: the click makes the first move toward it, by the outline's own route.
    const far = button === 'left' && sel ? this.reach().find((o) => same(o.to, tile) && o.moves > 1) : undefined;
    const first = sel && far ? { kind: 'move', thief: sel.kind, path: far.first } : null;
    if (sel && far && first && check(state, first) === null) {
      const warn = far.exposed ? `. The way crosses ${far.exposed} watched tile${far.exposed > 1 ? 's' : ''}: you will be seen` : '';
      return {
        kind: 'act',
        action: first,
        text: `${far.moves} moves away: this click makes the first (move ${far.first.length}, ${cost} AP), then click again${warn}`,
      };
    }
    // Several thieves can share a van tile: each click selects the next one there.
    const here = state.crew.filter((t) => same(t.pos, tile));
    if (here.length > 0 && button === 'left') {
      const i = here.findIndex((t) => t.kind === this.selected);
      if (i >= 0 && here.length === 1) return { kind: 'none', why: `${name(here[0]!.kind)} is selected.` };
      return { kind: 'select', thief: here[(i + 1) % here.length]!.kind };
    }
    if (!sel) return { kind: 'none', why: 'Select a thief first: click one, or press 1 to 3.' };
    // Only a loud action is here, and a left click never runs one.
    if (button === 'left' && !choice?.left && choice?.right?.loud) return { kind: 'none', why: 'Click: nothing.' };
    // A distant tile: a travel order (SPEC.md 3.2), by a route that avoids watched tiles and closed doors.
    if (button === 'left' && travelRoute(state, sel.kind, tile)) {
      return { kind: 'travel', thief: sel.kind, text: `travel there over several turns; the rest wait. Stops when anything new shows` };
    }
    if (sel.ap < 1) return { kind: 'none', why: `${name(sel.kind)} has no AP left. End the turn or pick another thief.` };
    // A known fixture within a move's tiles, such as a terminal beside the Hacker, is named by the hint
    // (clickNote) and nothing more: whether anyone could stand there only the full state could tell.
    // Farther than a move's tiles, it is out of reach whatever it is, so the hint says so.
    // moveRange reads only who carries the piece and how heavy it is, which the crew knows.
    const range = moveRange(state, sel);
    const beyond = Math.abs(tile.x - sel.pos.x) + Math.abs(tile.y - sel.pos.y) > range;
    if (!beyond && playerView(state).fixtures.some((f) => same(f.pos, tile))) return { kind: 'none', why: '' };
    return { kind: 'none', why: `Out of ${name(sel.kind)}'s reach this move (${range} tiles).` };
  }

  private key(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (k === ' ') {
      e.preventDefault();
      this.view.skip();
      return;
    }
    if (this.busy) return;
    const crew = this.state.crew;
    if (/^[1-9]$/.test(k)) {
      const t = crew[Number(k) - 1];
      if (t) this.select(t.kind);
    } else if (k === 'Tab') {
      e.preventDefault();
      const i = crew.findIndex((t) => t.kind === this.selected);
      const t = crew[(i + (e.shiftKey ? crew.length - 1 : 1)) % crew.length];
      if (t) this.select(t.kind);
    } else if (k === 'n' || k === 'N') this.toggleForecast();
    else if (k === 'z' || k === 'Z') this.undo();
    else if (k === 'c' || k === 'C') this.toggleCard();
    else if (k === 'Enter' || k === 'e' || k === 'E') void this.act({ kind: 'end' });
    else if (k === 'Escape') {
      this.selected = null;
      this.refresh();
    }
  }

  private select(kind: ThiefKind): void {
    if (kind !== this.selected) this.cardAct = null;
    this.selected = kind;
    const t = this.state.crew.find((x) => x.kind === kind);
    if (t) this.view.focus(t.pos);
    this.refresh();
  }

  /** Hide or show the info card. The choice is kept for the next heist when storage allows. */
  private toggleCard(): void {
    this.cardOpen = !this.cardOpen;
    try {
      this.store.setItem(CARD_KEY, this.cardOpen ? 'open' : 'closed');
    } catch {
      // Storage can be full or blocked; the card still hides for this heist.
    }
    this.refresh();
  }

  private toggleForecast(): void {
    this.forecast = !this.forecast;
    this.refresh();
  }

  private async act(action: Action): Promise<void> {
    if (this.busy || this.state.status !== 'playing') return;
    const why = check(this.state, action);
    if (why) {
      this.say(`Cannot: ${why}.`);
      return;
    }
    const r = step(this.state, action);
    this.history.push({ state: r.state, action, events: r.events });
    this.setBusy(true);
    this.say('');
    if (action.kind === 'end') this.log = [];
    this.log.push(...r.events.map(describe).filter((s): s is string => s !== null));
    this.writeUrl();
    this.refresh();
    await this.view.play(r.events, playerView(r.state));
    this.setBusy(false);
    this.refresh();
  }

  /** Play a travel order: its moves and turn ends go into the history like any others. */
  private async travel(thief: ThiefKind, to: Point): Promise<void> {
    if (this.busy || this.state.status !== 'playing') return;
    const r = travel(this.state, [{ thief, to }]);
    if (r.actions.length === 0) {
      this.say(`${name(thief)} cannot set off: no safe route this turn.`);
      return;
    }
    this.setBusy(true);
    this.say('');
    for (const [i, action] of r.actions.entries()) {
      const state = r.states[i]!;
      const events = r.events[i]!;
      this.history.push({ state, action, events });
      if (action.kind === 'end') this.log = [];
      this.log.push(...events.map(describe).filter((s): s is string => s !== null));
      this.writeUrl();
      this.refresh();
      await this.view.play(events, playerView(state));
    }
    this.say(TRAVEL_STOP[r.stop]);
    this.setBusy(false);
    this.refresh();
  }

  /** Undo the last move if it is this turn's, nobody was seen and it revealed nothing (SPEC.md 7). */
  private undoable(): boolean {
    const last = this.history[this.history.length - 1]!;
    const prev = this.history[this.history.length - 2];
    if (!prev || last.action?.kind !== 'move') return false;
    if (last.events.some((e) => e.type === 'seen' || e.type === 'won' || e.type === 'lost')) return false;
    return knows(playerView(prev.state)) === knows(playerView(last.state));
  }

  private undo(): void {
    if (this.busy || !this.undoable()) return;
    const last = this.history.pop()!;
    this.loaded = Math.min(this.loaded, this.history.length);
    this.selected = last.action?.thief ?? this.selected;
    this.log = [];
    this.view.show(playerView(this.state));
    this.writeUrl();
    this.say('Move undone.');
    this.refresh();
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    this.el.top.closest<HTMLElement>('.heist')!.dataset.busy = String(busy);
  }

  private say(text: string): void {
    this.el.message.textContent = text;
    this.el.message.hidden = text === '';
  }

  // ---- what to draw --------------------------------------------------------

  private selectedThief() {
    return this.state.crew.find((t) => t.kind === this.selected) ?? null;
  }

  /** Every tile the selected thief can end on this turn, cached per state and selection. */
  private reach() {
    const sel = this.selectedThief();
    if (!sel) return [];
    if (this.reachCache?.state !== this.state || this.reachCache.thief !== sel.kind) {
      this.reachCache = { state: this.state, thief: sel.kind, options: reachOptions(this.state, sel.kind) };
    }
    return this.reachCache.options;
  }

  /** What a move costs this thief now, as the simulation charges it. */
  private moveCost(thief: ThiefKind): number | undefined {
    return actionChoices(this.state, thief).find((c) => c.kind === 'move')?.cost;
  }

  private moves() {
    const sel = this.selectedThief();
    return sel && sel.ap >= 1 ? moveOptions(this.state, sel.kind) : [];
  }

  /**
   * Tiles where a click does something other than move, for the selected
   * thief: every legal action of any registered mechanic. An action that
   * walks a path other than a move, such as the Muscle's drag, is a right
   * click on the tile where the thief ends, by its shortest path, since a left
   * click there is the move. Cached per state and selection, since hovering
   * asks for it several times per refresh.
   */
  private choices(): TileChoice[] {
    const state = this.state;
    const sel = this.selectedThief();
    if (!sel || state.status !== 'playing') return [];
    if (this.choiceCache?.state === state && this.choiceCache.thief === sel.kind) return this.choiceCache.choices;
    type Found = { action: Action; name: string; loud: boolean; cost: number; skill: boolean; here: boolean };
    const label = ({ action, name, loud, cost, skill, here }: Found): TileAction => {
      // What it acts on is named once, on the hint's first line (tileName).
      const parts = [`${name.charAt(0).toLowerCase()}${name.slice(1)}${here ? ' here' : ''}`];
      if (cost !== 1) parts.push(`${cost} AP`);
      // A skill is a thief's quiet answer; say so, as loud answers say they are loud.
      if (loud) parts.push('loud');
      else if (skill) parts.push('silent');
      return { action, label: parts.join(', '), loud };
    };
    const byTile = new Map<string, { tile: Point; actions: Found[]; walked: Found | null }>();
    const entry = (tile: Point) => {
      const key = `${tile.x},${tile.y}`;
      const e = byTile.get(key) ?? { tile, actions: [], walked: null };
      byTile.set(key, e);
      return e;
    };
    // The simulation lists what this thief can do and which actions are loud;
    // it leaves out anything aimed at a guard or fixture the crew has not seen.
    const offered = actionChoices(state, sel.kind)
      .filter((c) => c.kind !== 'move')
      .flatMap((c) => c.actions.map((action, i) => ({ action, name: c.label, loud: c.noise !== null, cost: c.costs[i]!, skill: c.skill, here: false })));
    for (const found of offered) {
      const { action } = found;
      if (action.path) {
        const tile = walk(sel.pos, action.path).at(-1) ?? sel.pos;
        const e = entry(tile);
        if (!e.walked || action.path.length < (e.walked.action.path?.length ?? 0)) e.walked = { ...found, here: true };
        continue;
      }
      // A dry run says where an action without a tile acts, such as taking the piece. step() is pure.
      const tile = action.at ?? step(state, action).events.map((e) => ('at' in e ? e.at : null)).find((p) => p) ?? sel.pos;
      entry(tile).actions.push(found);
    }
    const reach = new Set(this.moves().map((o) => `${o.to.x},${o.to.y}`));
    const choices = [...byTile.values()].map(({ tile, actions, walked }) => {
      // Quiet answers first, a thief's own skill before what anyone can do:
      // a left click does the first, a right click the second.
      actions.sort((a, b) => Number(a.loud) - Number(b.loud) || Number(!a.skill) - Number(!b.skill));
      const labelled = actions.map(label);
      // Where a left click already means something, it keeps it and acting is a right click:
      // your own tile (stay selected), a tile you can move to (an unlocked door), a teammate (select them).
      // A loud action is never a left click, so a stray click cannot make noise the player did not choose.
      const own = same(tile, sel.pos) || reach.has(`${tile.x},${tile.y}`) || state.crew.some((t) => same(t.pos, tile));
      const left = own || actions[0]?.loud ? null : (labelled[0] ?? null);
      const right = (left ? labelled[1] : labelled[0]) ?? (walked ? label(walked) : null);
      return { tile, left, right };
    });
    this.choiceCache = { state, thief: sel.kind, choices };
    return choices;
  }

  private overlay(): BoardOverlay {
    const state = this.state;
    const playing = state.status === 'playing' && !this.busy;
    const forecast = this.forecast && state.status === 'playing' ? nextTurn(state) : null;
    if (!playing) return { selected: this.selected, reachable: [], path: null, actions: [], nextTurn: forecast, hover: null };
    const sel = this.selectedThief();
    const view = playerView(state);
    const cost = sel ? this.moveCost(sel.kind) : undefined;
    const options = this.moves();
    const hovered = this.hover && options.find((o) => same(o.to, this.hover!));
    // Two moves away: draw the first move, which is what a click there makes.
    const far = !hovered && this.hover ? this.reach().find((o) => same(o.to, this.hover!) && o.moves > 1) : undefined;
    // A left click on a tile action replaces the move, so its path is not drawn.
    const onAction = this.hover && this.choices().some((c) => c.left && same(c.tile, this.hover!));
    return {
      selected: this.selected,
      reachable: this.reach().map((o) => ({ tile: o.to, moves: o.moves, exposed: o.exposed })),
      path:
        sel && hovered && !onAction && cost !== undefined
          ? { tiles: walk(sel.pos, hovered.path), dirs: hovered.path, exposed: hovered.exposed, cost }
          : sel && far && !onAction && cost !== undefined
            ? { tiles: walk(sel.pos, far.first), dirs: far.first, exposed: far.exposed, cost }
            : null,
      actions: this.choices().map((c) => ({
        tile: c.tile,
        label: [tileName(view, c.tile), c.left && `click: ${c.left.label}`, c.right && `right-click: ${c.right.label}`].filter(Boolean).join('\n'),
      })),
      nextTurn: forecast,
      hover: this.hover,
    };
  }

  private refresh(): void {
    const state = this.state;
    this.view.setOverlay(this.overlay());
    const screen = this.el.top.closest<HTMLElement>('.heist')!;
    screen.dataset.status = state.status;
    const open = this.cardOpen;
    screen.dataset.card = open ? 'open' : 'closed';
    this.el.cardToggle.setAttribute('aria-label', `${open ? 'Hide' : 'Show'} the card (C)`);
    this.el.cardToggle.replaceChildren(el('span', '', open ? 'Hide' : 'Show card'), el('kbd', '', 'C'));
    screen.dataset.turn = String(state.turn);
    // The legend's reach swatch wears the selected thief's colour, as the board does.
    const sel = this.selectedThief();
    if (sel) screen.style.setProperty('--reach', thiefColour(sel.kind));
    else screen.style.removeProperty('--reach');

    const view = playerView(state);
    screen.dataset.alarm = view.alarm ? 'on' : 'off';
    this.el.top.replaceChildren(
      el('b', 'heist-museum', state.map.name),
      el('span', 'heist-turn', `Turn ${state.turn}`),
      view.alarm
        ? el('span', 'heist-clock alarm', `Alarm. Police in ${view.alarm.police}`)
        : el('span', 'heist-clock', `Day shift in ${view.clock}`),
      ...(view.arrested.length ? [el('span', 'heist-arrested', `Arrested: ${view.arrested.map(name).join(', ')}`)] : []),
      el('span', 'heist-piece', `Target: ${state.map.target.title}, ${state.map.target.artist}`),
    );

    const crewHtml = state.crew
      .map((t, i) => crewButton(t.kind, i + 1, t.ap, t.kind === this.selected, state.target.holder === t.kind))
      .join('');
    if (crewHtml !== this.drawn.crew) this.el.crew.innerHTML = this.drawn.crew = crewHtml;
    const infoHtml = this.selected ? infoCard(this.selected, state, this.cardAct) : '';
    if (infoHtml !== this.drawn.info) this.el.info.innerHTML = this.drawn.info = infoHtml;
    this.el.info.hidden = infoHtml === '';

    this.el.forecast.querySelector('b')!.textContent = `Next turn: ${this.forecast ? 'on' : 'off'}`;
    this.el.forecast.classList.toggle('on', this.forecast);
    (this.el.undo as HTMLButtonElement).disabled = this.busy || !this.undoable();
    (this.el.end as HTMLButtonElement).disabled = this.busy || state.status !== 'playing';

    this.el.click.textContent = this.clickNote();
    this.el.log.replaceChildren(...this.log.slice(-6).map((s) => el('li', '', s)));

    if (state.status === 'playing') {
      this.el.banner.hidden = true;
    } else {
      this.el.banner.hidden = false;
      const won = state.status === 'won';
      const again = el('a', 'heist-again', 'Try again');
      const everyone = [...state.crew.map((t) => t.kind), ...state.arrested];
      const params = new URLSearchParams({ seed: state.seed, crew: everyone.map((k) => thiefDef(k).letter).join('') });
      again.setAttribute('href', `?${params}`);
      this.el.banner.className = `heist-banner ${state.status}`;
      this.el.banner.replaceChildren(
        el('b', '', won ? 'Won' : 'Lost'),
        el(
          'p',
          '',
          won ? wonText(view) : lostText(view, this.history[this.history.length - 1]!.events),
        ),
        again,
      );
      if (!this.busy && !this.closeDebrief) {
        const first = this.history[0]!.state;
        this.closeDebrief = showDebrief(this.root.querySelector<HTMLElement>('.heist')!, {
          state,
          crew: first.crew.map((t) => t.kind),
          story: won ? wonText(view) : lostText(view, this.history[this.history.length - 1]!.events),
          replay: this.replay(),
          played: this.history.length > this.loaded,
          view: this.opts.params.get('view'),
          store: this.store,
        });
      }
    }
  }

  private clickNote(): string {
    const state = this.state;
    if (state.status !== 'playing') return 'The heist is over.';
    if (this.busy) return 'Security is moving. Click or press Space to skip.';
    const sel = this.selectedThief();
    if (!this.hover) {
      if (!sel) return 'Select a thief: click one, or press 1 to 3.';
      if (sel.ap < 1) return `${name(sel.kind)} is out of AP. Select another thief or end the turn.`;
      return `Point at a tile. The outlined floor is where ${name(sel.kind)} can get this turn, and a tile shows the moves it takes; amber is watched.`;
    }
    const left = this.clickAt(this.hover, 'left');
    const right = this.clickAt(this.hover, 'right');
    const here = tileName(playerView(state), this.hover);
    const lines: string[] = here ? [`${here}.`] : [];
    if (left.kind === 'select') lines.push(`Click: select ${name(left.thief)}.`);
    else if (left.kind === 'act' || left.kind === 'travel') lines.push(`Click: ${left.text}.`);
    else if (left.why) lines.push(left.why);
    if (right.kind === 'act') lines.push(`Right-click: ${right.text}.`);
    return lines.join(' ');
  }

  private replay(): string {
    return encodeReplay({
      seed: this.state.seed,
      crew: this.history[0]!.state.crew.map((t) => t.kind),
      actions: this.history.flatMap((h) => (h.action ? [h.action] : [])),
    });
  }

  private writeUrl(): void {
    const params = new URLSearchParams();
    const view = this.opts.params.get('view');
    if (view) params.set('view', view);
    params.set('replay', this.replay());
    history.replaceState(null, '', `?${params.toString().replace(/%7E/g, '~')}`);
  }
}

/** One line in the "last turn" log, in the planner's voice, or null to leave it out. */
function describe(e: SimEvent): string | null {
  switch (e.type) {
    case 'moved':
      return `${name(e.thief)} moved ${e.path.length}.`;
    case 'guardMoved':
      return `Guard ${e.guard} walked ${e.path.length}.`;
    case 'guardAlerted':
      return `Guard ${e.guard} heard something. Coming to look.`;
    case 'guardResumed':
      return `Guard ${e.guard} lost interest.`;
    case 'noise':
      return `Noise: ${e.cause}, heard ${e.radius} tiles out.`;
    case 'seen':
      return `${name(e.thief)} was seen by ${e.by}.`;
    case 'glimpsed':
      return `Guard ${e.by} caught a glimpse. Benefit of the doubt, once.`;
    case 'alarm':
      return `Alarm: ${e.cause}. Every guard is hunting.`;
    case 'arrested':
      return `${name(e.thief)} arrested${e.by === 'police' ? ' by the police' : ` by ${e.by}`}.`;
    case 'police':
      return 'The police are here.';
    case 'handedOff':
      return `${name(e.from)} handed the piece to ${name(e.to)}.`;
    case 'peeked':
      return `${name(e.thief)} peeked through the door.`;
    case 'targetTaken':
      return `${name(e.thief)} has the piece.`;
    case 'won':
      return 'The piece is in the van.';
    case 'chatted':
      return `${name(e.thief)} chats with guard ${e.guard}. It stays put this turn.`;
    case 'unmasked':
      return `${name(e.thief)} was seen with the piece. The disguise is gone for good.`;
    case 'knocked':
      // The noise line says it.
      return null;
    default: {
      // A mechanic's event, such as doorPicked or subdued: who, what, and on which guard.
      const fields = e as { type: string; thief?: ThiefKind; guard?: string };
      if (!fields.thief) return null;
      const what = fields.type.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
      return `${name(fields.thief)}: ${what}${fields.guard ? ` ${fields.guard}` : ''}.`;
    }
  }
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Where the heist screen keeps whether the info card is hidden, across heists. */
const CARD_KEY = 'questionable-provenance.card.v1';

/** Site storage, or one that keeps nothing when the browser blocks it: then even reading localStorage throws. */
function siteStore(): Store {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}

/** Whether the card was left open; open when nothing is saved or storage fails. */
function savedCardOpen(store: Store): boolean {
  try {
    return store.getItem(CARD_KEY) !== 'closed';
  } catch {
    return true;
  }
}

const TRAVEL_STOP: Record<ReturnType<typeof travel>['stop'], string> = {
  arrived: 'Arrived.',
  guard: 'Travel stopped: a guard came into view.',
  footsteps: 'Travel stopped: footsteps nearby.',
  revealed: 'Travel stopped: something new on the plan.',
  noise: 'Travel stopped: a noise.',
  seen: 'Travel stopped: seen.',
  blocked: 'Travel stopped: the way is watched or shut.',
  over: 'The heist is over.',
};

/** What the crew knows in a view, as one string, to tell whether a step revealed anything. */
function knows(v: PlayerView): string {
  return JSON.stringify([v.surveyed, v.fixtures.map((f) => f.id), v.guards.map((g) => g.id), v.footsteps]);
}

function wonText(v: PlayerView): string {
  const turns = `${v.turn} turn${v.turn > 1 ? 's' : ''}`;
  if (!v.alarm) return `The piece is in the van after ${turns}. Nobody saw a thing.`;
  const left = v.arrested.length ? ` ${v.arrested.map(name).join(' and ')} stayed behind with the police.` : '';
  const out = v.crew.filter((t) => !inVan(v, t.pos)).map((t) => name(t.kind));
  return `The piece is in the van after ${turns}, alarm and all.${left}${out.length ? ` ${out.join(' and ')} did not make the van: arrested.` : ''}`;
}

function lostText(v: PlayerView, events: readonly SimEvent[]): string {
  if (events.some((e) => e.type === 'police')) return 'The police arrived. Everyone outside the van was arrested.';
  return v.crew.length === 0 ? 'The whole crew was arrested.' : 'Arrested with the piece.';
}

/**
 * What the crew knows is on a tile, for the first line of its hint: a guard in
 * sight (standing or lying in a doorway, it is what a click acts on), a
 * fixture by the name the simulation gives it, or the piece. Null for a bare tile.
 */
function tileName(view: PlayerView, tile: Point): string | null {
  const guard = view.guards.find((g) => same(g.pos, tile));
  if (guard) return `Guard ${guard.id}${guard.subdued ? ', subdued' : ''}`;
  const piece = view.target.at !== null && same(view.target.at, tile);
  const fixture = view.fixtures.find((f) => same(f.pos, tile));
  if (!fixture) return piece ? 'The piece' : null;
  const what = fixtureName(fixture);
  return `${what.charAt(0).toUpperCase()}${what.slice(1)}${piece ? ', with the piece' : ''}`;
}

function name(kind: ThiefKind): string {
  return thiefDef(kind).name;
}

function inMap(state: State, p: Point): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < state.map.width && p.y < state.map.height;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text: string, key: string): HTMLButtonElement {
  const b = el('button', 'heist-button');
  b.type = 'button';
  b.append(el('b', '', text), el('kbd', '', key));
  return b;
}

function legend(): HTMLElement {
  const box = el('dl', 'heist-legend');
  const rows: [string, string][] = [
    ['watched', 'Watched now. Stepping here is seen.'],
    ['next', 'Watched during next security phase (N).'],
    ['reach', 'Where the selected thief can get this turn. Point at a tile for 1 or 2 moves.'],
    ['exposed', 'Reachable, but only through watched tiles.'],
    ['action', 'A skill: point at it to read what it does.'],
    ['cover', 'Hidden behind a bench or island from a far guard or camera. Point at it to read why.'],
  ];
  for (const [kind, text] of rows) box.append(el('dt', `swatch ${kind}`), el('dd', '', text));
  return box;
}
