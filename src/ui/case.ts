// Case the joint (SPEC.md section 7, issue #11): the museum's floor plan as
// the crew knows it before the heist, the target piece beside it, and the
// crew pick (#66, #85). The plan marks each obstacle on it with the thieves
// who have a clean answer to it, so the player can see who this museum needs,
// and a crew that cannot win the museum at all cannot start (Andy, #11).
//
// Every decision is the simulation's: which thieves can be picked and how
// many (the registry, crewSize), what the plan shows (playerView), who
// answers what (planAnswers), and whether the picked crew can win and which
// crew to try instead (crewReport, run in the crews worker so picking never
// freezes, #113, #169). This screen only lays
// them out. The van choice comes with #10's multi-van format.

import type { BoardOverlay, BoardView, CreateBoardView } from '../board-view.ts';
import {
  allThieves,
  crewKey,
  crewSize,
  newState,
  planAnswers,
  playerView,
  same,
  thiefDef,
  type CrewReport,
  type Museum,
  type PlanAnswer,
  type State,
  type Point,
  type ThiefKind,
} from '../sim/index.ts';
import { thiefColour } from '../look/index.ts';
import { baseMove, CREW, CREW_ORDER, moveScale, portrait } from '../crew/index.ts';
import { artworkCanvas, makeArtwork } from '../art/index.ts';
import { crewReports, type CrewReports } from './crews.ts';
import { dailyNumber, museumFor } from './seeds.ts';
import './case.css';

export interface CaseOptions {
  params: URLSearchParams;
  createView: CreateBoardView;
  /** Open the heist with these URL parameters. */
  go: (params: URLSearchParams) => void;
}

/** Shows the screen in root; returns a function that takes it down. */
export function showCaseTheJoint(root: HTMLElement, options: CaseOptions): () => void {
  const seed = options.params.get('seed') ?? '';
  const museum = museumFor(seed);
  if (!museum) {
    root.className = 'heist-error';
    root.textContent = `No museum for the seed "${seed}".`;
    return () => root.replaceChildren();
  }
  const screen = new CaseScreen(root, museum, seed, options);
  return () => screen.destroy();
}

class CaseScreen {
  private readonly seats: number;
  private readonly built: Map<ThiefKind, string>;
  private readonly plan: State;
  private readonly answers: PlanAnswer[];
  private readonly view: BoardView;
  private readonly el: Record<'top' | 'plan' | 'roster' | 'detail' | 'crew', HTMLElement>;
  /** The crews worker's report per crew (crewKey); null when it could not tell. A key with no entry is still being worked out. */
  private readonly reports = new Map<string, CrewReport | null>();
  private readonly asked = new Set<string>();
  private readonly crews: CrewReports;
  private picked: ThiefKind[] = [];
  /** The thief the pointer is on: the plan shows only their answers. */
  private focus: ThiefKind | null = null;
  private hover: Point | null = null;
  private suggestion: ThiefKind[] | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly museum: Museum,
    private readonly seed: string,
    private readonly opts: CaseOptions,
  ) {
    this.seats = crewSize(museum);
    this.built = new Map(allThieves().map((t) => [t.kind, t.letter]));
    // What the crew knows before anyone moves (3.10) is the same for every
    // crew, so the plan is read with the first full crew the registry offers.
    this.plan = newState(museum, allThieves().slice(0, this.seats).map((t) => t.kind), seed);
    this.answers = planAnswers(this.plan);

    root.className = 'case';
    root.innerHTML =
      `<div class="case-board"></div>` +
      `<header class="case-top"></header>` +
      `<aside class="case-side"><h3 class="case-h">The piece</h3><figure class="case-piece"></figure>` +
      `<h3 class="case-h">On the plan</h3><ul class="case-plan"></ul>` +
      `<p class="case-aside">Guards and their routes are never on the plan. Neither is anything the museum kept off it.</p></aside>` +
      `<footer class="case-dock"><div class="case-roster"></div>` +
      `<section class="case-crew"><span class="case-k">Tonight's crew</span><div class="case-detail"></div><div class="case-seats"></div></section></footer>`;
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    this.el = { top: q('.case-top'), plan: q('.case-plan'), roster: q('.case-roster'), detail: q('.case-detail'), crew: q('.case-seats') };
    this.piece(q('.case-piece'));

    this.view = opts.createView(q('.case-board'));
    this.view.onInput((input) => {
      if (input.type !== 'hover') return;
      this.hover = input.tile;
      this.draw();
    });

    root.addEventListener('click', (e) => this.click(e));
    root.addEventListener('pointerover', (e) => this.point(e));
    root.addEventListener('pointerleave', () => this.point(null));
    // Which crews can win takes a second or more to work out, so a worker starts on it while the player picks.
    this.crews = crewReports(seed, (crew, report) => {
      this.reports.set(crewKey(crew), report);
      this.render();
    });
    this.render();
  }

  destroy(): void {
    this.crews.stop();
    this.view.destroy();
    this.root.replaceChildren();
  }

  private piece(figure: HTMLElement): void {
    const t = this.museum.map.target;
    figure.append(artworkCanvas(makeArtwork(this.museum.map.id), 108));
    const caption = document.createElement('figcaption');
    caption.innerHTML =
      `<b>${t.title}</b><span>${t.artist}, ${t.year}</span><i>${t.note}</i>` +
      `<span class="case-weight">${t.weight === 'heavy' ? 'Heavy: slows anyone but the Muscle' : 'Light: anyone can carry it'}</span>`;
    figure.append(caption);
  }

  // ---- input ----------------------------------------------------------------

  private click(e: Event): void {
    const target = e.target as Element;
    const card = target.closest<HTMLElement>('[data-thief]');
    if (card) this.toggle(card.dataset.thief!);
    else if (target.closest('.case-suggest') && this.suggestion) this.picked = [...this.suggestion];
    else if (target.closest('.case-go')) return this.start();
    else return;
    this.ask();
    this.render();
  }

  /** Asks the crews worker about the picked crew once every seat is filled, the first time this crew is picked. */
  private ask(): void {
    const key = crewKey(this.picked);
    if (this.picked.length < this.seats || this.asked.has(key)) return;
    this.asked.add(key);
    this.crews.ask(this.picked);
  }

  /** Pointing at a thief shows only their answers on the plan; pointing at an obstacle rings it on the board. */
  private point(e: Event | null): void {
    const target = e?.target as Element | undefined;
    const kind = target?.closest<HTMLElement>('[data-thief]')?.dataset.thief ?? null;
    const at = target?.closest<HTMLElement>('[data-at]')?.dataset.at?.split(',').map(Number);
    const tile = at ? { x: at[0]!, y: at[1]! } : null;
    if (kind === this.focus && (!tile || (this.hover && same(tile, this.hover)))) return;
    this.focus = kind;
    if (tile) {
      this.hover = tile;
      this.view.focus(tile);
    }
    this.draw();
  }

  private toggle(kind: ThiefKind): void {
    if (!this.built.has(kind)) return;
    const i = this.picked.indexOf(kind);
    if (i >= 0) this.picked.splice(i, 1);
    else if (this.picked.length < this.seats) this.picked.push(kind);
  }

  private start(): void {
    if (this.verdict() !== true) return;
    const params = new URLSearchParams({ seed: this.seed, crew: this.picked.map((k) => this.built.get(k)!).join('') });
    const view = this.opts.params.get('view');
    if (view) params.set('view', view);
    this.opts.go(params);
  }

  // ---- rules, read from the simulation -----------------------------------------

  /** The picked crew's report: undefined until every seat is filled and the crews worker answers, null if it could not tell. */
  private report(): CrewReport | null | undefined {
    if (this.picked.length < this.seats) return undefined;
    return this.reports.get(crewKey(this.picked));
  }

  /** Whether the picked crew can win: null until every seat is filled, 'checking' until the crews worker answers. */
  private verdict(): boolean | null | 'checking' {
    if (this.picked.length < this.seats) return null;
    const r = this.report();
    // Without an answer every crew may start, as when canWin gives up at its search limit.
    return r === undefined ? 'checking' : (r?.canWin ?? true);
  }

  // ---- drawing ----------------------------------------------------------------

  private render(): void {
    const v = this.verdict();
    this.suggestion = v === false ? (this.report()?.suggestion ?? null) : null;
    // The picked thieves stand on the van in seat order; empty seats stay empty.
    const view = playerView(this.plan);
    this.view.show({ ...view, crew: this.picked.map((kind, i) => ({ ...view.crew[i]!, kind })) });

    const daily = dailyNumber(this.seed);
    this.el.top.innerHTML =
      `<b class="case-museum">${this.museum.map.name}</b><span>Case the joint</span>` +
      (daily ? `<span class="case-daily">Daily heist #${daily}</span>` : '') +
      `<span class="case-count">${this.picked.length} of ${this.seats}</span>`;

    this.el.roster.innerHTML = CREW_ORDER.map((k) => this.card(k)).join('');
    this.el.crew.innerHTML =
      Array.from({ length: this.seats }, (_, i) => {
        const k = this.picked[i];
        return k ? `<span class="case-slot full">${portrait(k, 'mini')}${CREW[k]?.role ?? thiefDef(k).name}</span>` : `<span class="case-slot">Empty seat</span>`;
      }).join('') +
      `<button type="button" class="case-go"${v === true ? '' : ' disabled'}>${
        v === null ? `Pick ${this.seats - this.picked.length} more` : v === 'checking' ? 'Checking the crew…' : v ? 'Start the heist' : 'This crew cannot win here'
      }</button>`;
    this.el.detail.innerHTML = this.detail(v);
    this.draw();
  }

  /** The note above the seats: what the crew covers, or why it cannot start and who could. */
  private detail(v: boolean | null | 'checking'): string {
    if (v === false) {
      const s = this.suggestion;
      return (
        `<span class="case-why">No way in and out for these ${this.seats}: something on the route has no answer in this crew, clean or loud.</span>` +
        (s ? `<button type="button" class="case-suggest">Try ${s.map((k) => role(k)).join(', ')}</button>` : '')
      );
    }
    if (this.picked.length === 0) return 'Pick who goes in. The plan marks what each of them can deal with quietly.';
    const open = this.answers.filter((a) => !a.answers.some((x) => this.picked.includes(x.thief)));
    if (open.length === 0) return 'A quiet answer for everything on the plan.';
    return `<span class="case-why">${open.length} thing${open.length > 1 ? 's' : ''} on the plan with no quiet answer in this crew: the loud way, or round.</span>`;
  }

  private card(k: ThiefKind): string {
    const c = CREW[k];
    if (!c) return '';
    const can = this.built.has(k);
    const seat = this.picked.indexOf(k) + 1;
    const mine = this.answers.flatMap((a) => a.answers.filter((x) => x.thief === k).map((x) => x.label));
    return (
      `<button type="button" class="case-card${seat ? ' on' : ''}${can ? '' : ' locked'}${k === this.focus ? ' focus' : ''}" data-thief="${k}" ` +
      `aria-pressed="${seat > 0}" aria-label="${c.name}, ${c.role}${can ? '' : ', not built yet'}"${can ? '' : ' aria-disabled="true"'}>` +
      `<span class="case-fig">${portrait(k, 'full')}</span>` +
      (seat ? `<span class="case-seat">${seat}</span>` : '') +
      `<span class="case-txt"><span class="case-name">${c.name}</span>` +
      `<span class="case-role"><span class="case-chip" style="background:${thiefColour(k)}"></span>${c.role}</span>` +
      `<span class="case-move">Move ${moveScale(baseMove(k))}</span>` +
      (can
        ? `<span class="case-uses${mine.length ? '' : ' none'}">${mine.length ? `Here: ${unique(mine).join(', ').toLowerCase()}` : 'No quiet answer on the plan'}</span>`
        : '<span class="case-uses none">Not built yet</span>') +
      `</span></button>`
    );
  }

  /** The plan list and the board overlay: every answer, or only the pointed-at thief's. */
  private draw(): void {
    this.el.roster.querySelectorAll<HTMLElement>('[data-thief]').forEach((c) => c.classList.toggle('focus', c.dataset.thief === this.focus));
    const shown = this.answers.filter((a) => !this.focus || a.answers.some((x) => x.thief === this.focus));
    this.el.plan.innerHTML = this.answers.length
      ? this.answers
          .map((a) => {
            const crewHas = a.answers.some((x) => this.picked.includes(x.thief));
            const dim = this.focus && !shown.includes(a);
            return (
              `<li class="case-ob${dim ? ' dim' : ''}${this.hover && same(this.hover, a.at) ? ' hot' : ''}" data-at="${a.at.x},${a.at.y}">` +
              `<span class="case-what">${this.what(a)}</span>` +
              a.answers
                .map(
                  (x) =>
                    `<span class="case-ans${this.picked.includes(x.thief) ? ' in' : ''}"><span class="case-chip" style="background:${thiefColour(x.thief)}"></span>${role(x.thief)}: ${x.label.toLowerCase()}</span>`,
                )
                .join('') +
              (this.picked.length && !crewHas ? `<span class="case-gap">No quiet answer in this crew</span>` : '') +
              `</li>`
            );
          })
          .join('')
      : '<li class="case-ob">Nothing on the plan that needs a specialist.</li>';
    const actions = shown.map((a) => ({ tile: a.at, label: a.answers.map((x) => `${role(x.thief)}: ${x.label.toLowerCase()}`).join('\n') }));
    const hovered = this.hover && actions.find((a) => a.tile.x === this.hover!.x && a.tile.y === this.hover!.y);
    const overlay: BoardOverlay = {
      selected: null,
      reachable: [],
      path: null,
      actions,
      note: hovered ? hovered.label : null,
      nextTurn: null,
      hover: this.hover,
    };
    this.view.setOverlay(overlay);
  }

  /** What the obstacle is, in the planner's words: the fixture kind and the room it opens onto. */
  private what(a: PlanAnswer): string {
    if (a.fixture === null) return 'The piece';
    const f = this.museum.fixtures.find((x) => x.id === a.fixture);
    const room = roomNear(this.museum, a.at);
    return `${f?.kind ?? 'fixture'}${room ? `, ${room}` : ''}`;
  }
}

function role(kind: ThiefKind): string {
  return CREW[kind]?.role ?? thiefDef(kind).name;
}

function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/** The room a tile is in, or the first room next to it, for doors between rooms. */
function roomNear(museum: Museum, p: Point): string | null {
  const { map } = museum;
  for (const q of [p, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }, { x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }]) {
    if (q.x < 0 || q.y < 0 || q.x >= map.width || q.y >= map.height) continue;
    const r = map.roomOf[q.y * map.width + q.x] ?? -1;
    if (r >= 0) return map.rooms[r]?.name ?? null;
  }
  return null;
}
