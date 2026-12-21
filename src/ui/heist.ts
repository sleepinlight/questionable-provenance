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
  allThieves,
  check,
  decodeReplay,
  encodeReplay,
  inVan,
  reachOptions,
  actionChoices,
  actionTiles,
  heistOver,
  policeHere,
  tileAnswer,
  newState,
  nextTurn,
  playerView,
  renderText,
  same,
  step,
  thiefDef,
  travel,
  tuning,
  walk,
  type PlayerView,
  type Action,
  type Challenge,
  type Point,
  type SimEvent,
  type ReachOption,
  type TileAnswer,
  type State,
  type ThiefKind,
} from '../sim/index.ts';
import { crewButton, infoCard } from '../crew/index.ts';
import { thiefColour } from '../look/index.ts';
import { showDebrief } from './debrief.ts';
import { flagOn, hasGame, minigameFlags, minigameSetting, playMinigame, type MinigameFlags, type MinigameSetting } from './minigames/index.ts';
import { museumFor } from './seeds.ts';
import type { Store } from './store.ts';
import './heist.css';

export interface HeistOptions {
  params: URLSearchParams;
  createView: CreateBoardView;
  /** Saved settings: the card's open or hidden state, and the debrief's scores and collection. */
  store: Store;
}

declare global {
  interface Window {
    /**
     * Test hook: the heist as text (SPEC.md section 10) and as a replay string, and a mini-game opened over
     * this screen for any challenge, such as another level or a wired fixture, resolving with its fumbles.
     */
    heist?: { text(): string; replay(): string; minigame(challenge: Partial<Challenge>): Promise<number> };
  }
}

interface Entry {
  state: State;
  action: Action | null;
  events: SimEvent[];
}

/** Starts the heist screen in root; returns a function that takes it down. */
export function startHeist(root: HTMLElement, options: HeistOptions): () => void {
  const loaded = load(options.params, flagOn(minigameFlags(options.params, options.store), 'run'));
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

/** chase: a new heist plays with the getaway chase (3.6), the run game's feature switch; a replay plays as it was recorded. */
function load(params: URLSearchParams, chase: boolean): { history: Entry[]; note: string } | { error: string } {
  try {
    const text = params.get('replay');
    if (text) {
      const replay = decodeReplay(text);
      const museum = museumFor(replay.seed);
      if (!museum) return { error: `No museum for the seed ${replay.seed}.` };
      const history: Entry[] = [{ state: newState(museum, replay.crew, replay.seed, { chase: replay.chase }), action: null, events: [] }];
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
    return { history: [{ state: newState(museum, crew, seed, { chase }), action: null, events: [] }], note: '' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

class Heist {
  private readonly view: BoardView;
  private readonly el: Record<'top' | 'crew' | 'info' | 'click' | 'log' | 'banner' | 'forecast' | 'undo' | 'end' | 'message' | 'cardToggle', HTMLElement>;
  private selected: ThiefKind | null;
  private hover: Point | null = null;
  /** The next-turn forecast (3.3), on from the start so a guard's next steps are never a surprise (#224). */
  private forecast = true;
  private busy = false;
  /** A mini-game is open over the board: the board draws no selection, so the 3D view stops redrawing every frame. */
  private playing = false;
  private log: string[] = [];
  /** The info card tile shown in its detail strip (an action kind or planned skill), or null for the first skill. */
  private cardAct: string | null = null;
  /** Markup last written to the crew bar and card, so a hover elsewhere does not rebuild them. */
  private drawn = { crew: '', info: '' };
  /** Whether the info card is shown (C hides it). */
  private cardOpen: boolean;
  private tileCache: { state: State; thief: ThiefKind; tiles: TileAnswer[]; answers: Map<string, TileAnswer> } | null = null;
  private reachCache: { state: State; thief: ThiefKind; options: ReachOption[] } | null = null;
  /** Which mini-games play (their feature flags) and how (the player's setting, 3.11). */
  private readonly minigames: { flags: MinigameFlags; setting: MinigameSetting };

  constructor(
    private readonly root: HTMLElement,
    private readonly opts: HeistOptions,
    private readonly history: Entry[],
    note: string,
  ) {
    this.loaded = history.length;
    this.cardOpen = savedCardOpen(opts.store);
    this.minigames = { flags: minigameFlags(opts.params, opts.store), setting: minigameSetting(opts.store) };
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
    const forecast = button('Next turn: on', 'N');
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
    this.selected = this.ready();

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
    window.heist = {
      text: () => renderText(this.state),
      replay: () => this.replay(),
      minigame: (c) =>
        this.minigame(
          {
            game: 'pins',
            level: tuning.MINIGAME_LEVEL,
            fixture: 'test',
            seed: '1f2e3d4c',
            wired: false,
            forgiven: tuning.FUMBLES_FORGIVEN,
            note: '',
            ...c,
          },
          'Test',
        ),
    };
    if (note) this.say(note);
    this.refresh();
    // A link can stop in the getaway (3.6): the next run starts at once.
    void this.runNext();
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
    else if (what.kind === 'act') void this.act(what.action, what);
    else if (what.kind === 'travel') void this.travel(what.thief, input.tile);
    else if (what.why) this.say(what.why);
  }

  /** What a click on this tile would do now: the single source for the click note and the click itself. */
  private clickAt(
    tile: Point,
    button: 'left' | 'right',
  ):
    | { kind: 'select'; thief: ThiefKind }
    | { kind: 'act'; action: Action; text: string; challenge: Challenge | null }
    | { kind: 'travel'; thief: ThiefKind; text: string }
    | { kind: 'none'; why: string } {
    const sel = this.selectedThief();
    const answer = sel ? this.answer(tile) : null;
    const click = answer && (button === 'left' ? answer.left : answer.right);
    // A move or action wins over selecting whoever stands there: thieves share
    // van tiles, and the carrier must be able to walk into an occupied one.
    if (click?.kind === 'act') return { kind: 'act', action: click.action, text: click.text, challenge: click.challenge };
    if (button === 'right') return { kind: 'none', why: '' };
    // Several thieves can share a van tile: each click selects the next one there.
    const here = this.state.crew.filter((t) => same(t.pos, tile));
    if (here.length > 0) {
      const i = here.findIndex((t) => t.kind === this.selected);
      if (i >= 0 && here.length === 1) return { kind: 'none', why: `${name(here[0]!.kind)} is selected.` };
      return { kind: 'select', thief: here[(i + 1) % here.length]!.kind };
    }
    if (!sel || !answer) return { kind: 'none', why: 'Select a thief first: click one, or press 1 to 3.' };
    if (click?.kind === 'travel') return { kind: 'travel', thief: sel.kind, text: click.text };
    return { kind: 'none', why: answer.why ?? '' };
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
      this.opts.store.setItem(CARD_KEY, this.cardOpen ? 'open' : 'closed');
    } catch {
      // Storage can be full or blocked; the card still hides for this heist.
    }
    this.refresh();
  }

  private toggleForecast(): void {
    this.forecast = !this.forecast;
    this.refresh();
  }

  /** Play an action. A click's mini-game (3.11) plays first, on a frozen board, and the action goes with its fumbles. */
  private async act(action: Action, click?: { text: string; challenge: Challenge | null }): Promise<void> {
    // In the getaway only the runs are played (runNext); ending the turn is not.
    const status = this.state.status;
    if (this.busy || heistOver(this.state) || (status === 'getaway' && action.kind === 'end')) return;
    const challenge = click?.challenge;
    // A game switched off by its flag, or not built yet, counts as clean, as does the Off setting.
    const play = !!challenge && flagOn(this.minigames.flags, challenge.game) && this.minigames.setting !== 'off' && hasGame(challenge);
    if (challenge && action.thief && play) {
      const fumbles = await this.minigame(challenge, `${name(action.thief)}: ${click.text}`);
      // A clean win leaves the count out, as a replay without fumbles has none.
      if (fumbles > 0) action = { ...action, fumbles };
    }
    // Clicks only offer actions the sim's tile answer gave, judged on what the crew knows; step() decides what happens.
    const r = this.attempt(() => step(this.state, action));
    if (!r) return;
    this.setBusy(true);
    try {
      this.history.push({ state: r.state, action, events: r.events });
      this.say('');
      if (action.kind === 'end') this.log = [];
      if (action.fumbles && action.thief) this.log.push(`${name(action.thief)} fumbled ${times(action.fumbles)} first.`);
      this.log.push(...r.events.map(describe).filter((s): s is string => s !== null));
      this.writeUrl();
      this.refresh();
      await this.animate(r.events, r.state);
    } finally {
      this.setBusy(false);
      this.refresh();
    }
    void this.runNext();
  }

  /**
   * In the getaway (3.6), play the next listed thief's run: their only
   * action, with its one-try chase game. Each run, once animated, calls this
   * again, until the getaway ends.
   */
  private async runNext(): Promise<void> {
    const kind = playerView(this.state).runners[0];
    if (this.busy || this.state.status !== 'getaway' || !kind) return;
    const choice = actionChoices(this.state, kind).flatMap((c) => c.actions.map((a) => ({ ...a, label: c.label })))[0];
    if (!choice) return;
    this.selected = kind;
    this.say(`The police are here. ${name(kind)} runs for the van.`);
    await this.act(choice.action, { text: choice.label.toLowerCase(), challenge: choice.challenge });
  }

  /** Play a mini-game over the frozen board; resolves with the fumbles before the win. */
  private async minigame(challenge: Challenge, title: string): Promise<number> {
    this.setBusy(true);
    this.playing = true;
    this.refresh();
    try {
      const screen = this.el.top.closest<HTMLElement>('.heist')!;
      return await playMinigame(screen, { challenge, title, relaxed: this.minigames.setting === 'relaxed', target: this.state.map.id });
    } finally {
      this.playing = false;
      this.setBusy(false);
      this.refresh();
    }
  }

  /** Play a travel order: its moves and turn ends go into the history like any others. */
  private async travel(thief: ThiefKind, to: Point): Promise<void> {
    if (this.busy || this.state.status !== 'playing') return;
    const r = this.attempt(() => travel(this.state, [{ thief, to }]));
    if (!r) return;
    if (r.actions.length === 0) {
      this.say(`${name(thief)} cannot set off: no safe route this turn.`);
      return;
    }
    this.setBusy(true);
    try {
      this.say('');
      for (const [i, action] of r.actions.entries()) {
        const state = r.states[i]!;
        const events = r.events[i]!;
        this.history.push({ state, action, events });
        if (action.kind === 'end') this.log = [];
        this.log.push(...events.map(describe).filter((s): s is string => s !== null));
        this.writeUrl();
        this.refresh();
        await this.animate(events, state);
      }
      this.say(TRAVEL_STOP[r.stop]);
    } finally {
      this.setBusy(false);
      this.refresh();
    }
    void this.runNext();
  }

  /**
   * Run the sim for a click. If it throws, which is a bug, nothing is played,
   * the message line says why and the screen stays usable; returns null.
   */
  private attempt<T>(run: () => T): T | null {
    try {
      return run();
    } catch (e) {
      console.error(e);
      this.say(`Something went wrong, so nothing happened: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /** Animate a step. If the view throws, the board jumps straight to the step's result instead. */
  private async animate(events: readonly SimEvent[], state: State): Promise<void> {
    const view = playerView(state);
    try {
      await this.view.play(events, view);
    } catch (e) {
      console.error(e);
      this.view.show(view);
    }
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

  /** The first thief who can still act this turn, or null: who the card shows at the start and after an arrest. */
  private ready(): ThiefKind | null {
    return this.state.crew.find((t) => t.ap > 0)?.kind ?? null;
  }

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

  /**
   * The selected thief's tile answers from the sim: every tile with an action
   * (the board's marks), and each tile asked about. Cached per state and
   * selection, since a refresh asks several times.
   */
  private tiles(): TileAnswer[] {
    return this.cached()?.tiles ?? [];
  }

  /** What pointing at or clicking this tile does for the selected thief. */
  private answer(tile: Point): TileAnswer | null {
    const c = this.cached();
    if (!c) return null;
    const key = `${tile.x},${tile.y}`;
    let a = c.answers.get(key);
    if (!a) c.answers.set(key, (a = tileAnswer(this.state, c.thief, tile)));
    return a;
  }

  private cached() {
    const sel = this.selectedThief();
    if (!sel || this.state.status !== 'playing') return null;
    if (this.tileCache?.state !== this.state || this.tileCache.thief !== sel.kind) {
      this.tileCache = { state: this.state, thief: sel.kind, tiles: actionTiles(this.state, sel.kind), answers: new Map() };
    }
    return this.tileCache;
  }

  private overlay(): BoardOverlay {
    const state = this.state;
    const playing = state.status === 'playing' && !this.busy;
    const forecast = this.forecast && state.status === 'playing' ? nextTurn(state) : null;
    if (!playing) return { selected: this.playing ? null : this.selected, reachable: [], path: null, actions: [], note: null, nextTurn: forecast, hover: null };
    const sel = this.selectedThief();
    const hovered = sel && this.hover ? this.answer(this.hover) : null;
    // The path drawn is the move a left click there makes; a click that acts instead draws none.
    const move = hovered?.left?.kind === 'act' ? hovered.left.walk : null;
    return {
      selected: this.selected,
      reachable: this.reach().map((o) => ({ tile: o.to, moves: o.moves, exposed: o.exposed })),
      path: sel && move ? { tiles: walk(sel.pos, move.dirs), dirs: move.dirs, exposed: move.exposed, cost: move.cost } : null,
      actions: this.tiles().map((t) => ({ tile: t.tile, label: t.note ?? '' })),
      note: this.hover ? (hovered ?? tileAnswer(state, null, this.hover)).note : null,
      nextTurn: forecast,
      hover: this.hover,
    };
  }

  private refresh(): void {
    const state = this.state;
    // An arrested thief leaves the crew (3.6), so her card and marks go with her: the next thief who can act takes over.
    if (this.selected && !this.selectedThief()) {
      this.selected = this.ready();
      this.cardAct = null;
    }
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
      view.runners.length > 0
        ? el('span', 'heist-clock alarm', 'The police are here. Run for the van')
        : view.alarm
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

    if (!heistOver(state)) {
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
          store: this.opts.store,
        });
      }
    }
  }

  private clickNote(): string {
    const state = this.state;
    if (state.status === 'getaway') return 'The police are here: each thief close enough runs for the van, one try each.';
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
    const here = this.answer(this.hover)?.name;
    const lines: string[] = here ? [`${here}.`] : [];
    if (left.kind === 'select') lines.push(`Click: select ${name(left.thief)}.`);
    else if (left.kind === 'act' || left.kind === 'travel') lines.push(`Click: ${left.text}.`);
    else if (left.why) lines.push(left.why);
    if (right.kind === 'act') lines.push(`Right-click: ${right.text}.`);
    lines.push(...(this.answer(this.hover)?.blocked ?? []));
    return lines.join(' ');
  }

  private replay(): string {
    const first = this.history[0]!.state;
    return encodeReplay({
      seed: this.state.seed,
      crew: first.crew.map((t) => t.kind),
      ...(first.chase ? { chase: true } : {}),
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
    case 'wireTripped':
      return `${name(e.thief)} fumbled the ${e.what ?? 'fixture'} once too often. It was wired.`;
    case 'alarm':
      return `Alarm: ${e.cause}. Every guard is hunting.`;
    case 'arrested':
      return `${name(e.thief)} arrested${e.by === 'police' ? ' by the police' : ` by ${e.by}`}.`;
    case 'police':
      return 'The police are here.';
    case 'getaway':
      return `Running for the van: ${e.runners.map(name).join(', then ')}.`;
    case 'ran':
      return e.made ? `${name(e.thief)} made the van.` : `${name(e.thief)} stumbled.`;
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
    case 'moveBlocked':
      return `${e.by ?? 'Something'} blocks ${name(e.thief)}'s way.`;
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

/** Where the heist screen keeps whether the info card is hidden, across heists. */
const CARD_KEY = 'questionable-provenance.card.v1';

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
  if (policeHere(v.alarm)) return `The piece made the van in the getaway, police at the door, after ${turns}.${v.arrested.length ? ` ${v.arrested.map(name).join(' and ')} stayed behind with the police.` : ''}`;
  const left = v.arrested.length ? ` ${v.arrested.map(name).join(' and ')} stayed behind with the police.` : '';
  const out = v.crew.filter((t) => !inVan(v, t.pos)).map((t) => name(t.kind));
  return `The piece is in the van after ${turns}, alarm and all.${left}${out.length ? ` ${out.join(' and ')} did not make the van: arrested.` : ''}`;
}

function lostText(v: PlayerView, events: readonly SimEvent[]): string {
  const ran = events.find((e) => e.type === 'ran');
  if (ran) return `${name(ran.thief)} stumbled in the getaway with the piece. Arrested.`;
  if (events.some((e) => e.type === 'police')) return 'The police arrived. Everyone outside the van was arrested.';
  return v.crew.length === 0 ? 'The whole crew was arrested.' : 'Arrested with the piece.';
}

/** "once", "twice", "3 times". */
function times(n: number): string {
  return n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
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
