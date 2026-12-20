// Fun metrics (issue #27): numbers the bots can measure that stand in for "is
// it fun", per museum, with the healthy ranges from the team's Fun metrics
// artifact. They are proxies; only playtests say whether a museum is fun.
//
// The search bot finds one win per search, so routes are found by searching
// again with one way in left open, or with a skill the last win used
// forbidden. Every win is replayed on the real museum and read from there.

import { allThieves, challengeFor, check, encodeReplay, exits, handMadeIds, legalActions, newState, same, step } from '../sim/index.ts';
import type { Action, Museum, Point, State, ThiefKind } from '../sim/index.ts';
import { fuzz, type FuzzOptions, type FuzzReport } from './random.ts';
import { searchHeist, type SearchOptions, type SearchResult } from './search.ts';

/** A guard move that passes within this many tiles of a thief is a close call. */
export const CLOSE_CALL_TILES = 2;
/** A route counts toward route spread when it wins within this many turns of the fastest win. */
export const ROUTE_WINDOW = 3;
/** Turn cap for the first search with each crew, the search bot's own default. */
const SEARCH_TURNS = 40;
/** Thieves SPEC section 4 plans; crew spread and dominance need them all. */
const FULL_CREW = 6;
/**
 * Museum 1 is the tutorial: it may have one way in (Fun metrics artifact), and
 * every trio may win it, so crew spread has no upper bound there (Andy, #81).
 */
const TUTORIAL = new Set(['museum-1']);

/** What one heist did, read by replaying it on the real museum. */
export interface HeistReading {
  won: boolean;
  turns: number;
  /** Way in, how the case was opened and how each guard was handled, such as "door 7,5 by pick; case by crack; g1 avoided, g2 subdued". */
  route: string;
  /** The way in alone, such as "door 7,5". */
  wayIn: string;
  /** Guard moves that passed within CLOSE_CALL_TILES of a thief. */
  closeCalls: number;
  /** Closest any guard who was up came to any thief, in tiles (Manhattan), or null if none ever shared the board. */
  tightest: number | null;
  /** The alarm never started. */
  ghost: boolean;
  /** Turns left on the night clock at the end. */
  clockLeft: number;
}

const key = (p: Point) => `${p.x},${p.y}`;
const gap = (from: Point[], to: Point[]) => Math.min(Infinity, ...from.flatMap((a) => to.map((b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y))));

/** Replay a heist on the museum and read its route and close calls. Throws if an action is illegal. */
export function readHeist(museum: Museum, crew: ThiefKind[], actions: Action[]): HeistReading {
  const doors = exits(museum.map);
  let state = newState(museum, crew, museum.map.id);
  let wayIn: Point | null = null;
  let closeCalls = 0;
  let tightest = Infinity;
  const heard = new Set<string>();
  /** The first action that changed the fixture on each tile: a pick, a force, a crack, a smash. */
  const changedBy = new Map<string, string>();
  for (const a of actions) {
    const before = new Map(state.fixtures.map((f) => [f.id, JSON.stringify(f)]));
    const r = step(state, a);
    state = r.state;
    if (a.kind !== 'end') {
      for (const f of state.fixtures) if (before.get(f.id) !== JSON.stringify(f) && !changedBy.has(key(f.pos))) changedBy.set(key(f.pos), a.kind);
    }
    const thieves = state.crew.map((t) => t.pos);
    const up = state.guards.filter((g) => !g.subdued).map((g) => g.pos);
    for (const e of r.events) {
      if (e.type === 'moved') {
        wayIn ??= e.path.find((p) => doors.some((d) => same(d, p))) ?? null;
        tightest = Math.min(tightest, gap(e.path, up));
      } else if (e.type === 'guardMoved') {
        const d = gap(e.path, thieves);
        if (d <= CLOSE_CALL_TILES) closeCalls += 1;
        tightest = Math.min(tightest, d);
      } else if (e.type === 'noise') {
        for (const g of e.guards) heard.add(g);
      }
    }
    tightest = Math.min(tightest, gap(thieves, up));
  }
  const fixtureAt = (p: Point) => museum.fixtures.find((f) => same(f.pos, p))?.kind ?? 'gap';
  const by = (p: Point) => (changedBy.has(key(p)) ? ` by ${changedBy.get(key(p))}` : '');
  const wayInText = wayIn ? `${fixtureAt(wayIn)} ${key(wayIn)}` : 'never inside';
  const guards = state.guards.map((g) => `${g.id} ${g.subdued ? 'subdued' : heard.has(g.id) ? 'lured' : 'avoided'}`);
  return {
    won: state.status === 'won',
    turns: state.turn,
    route: [`${wayInText}${wayIn ? by(wayIn) : ''}`, `${fixtureAt(museum.targetAt)}${by(museum.targetAt)}`, ...guards].join('; '),
    wayIn: wayInText,
    closeCalls,
    tightest: Number.isFinite(tightest) ? tightest : null,
    ghost: state.alarm === null,
    clockLeft: state.clock,
  };
}

/** The museum with every entrance but one walled up, so the search bot has to use that one. */
function onlyEntrance(museum: Museum, keep: Point): Museum {
  const shut = exits(museum.map).filter((p) => !same(p, keep));
  const terrain = [...museum.map.terrain];
  for (const p of shut) terrain[p.y * museum.map.width + p.x] = 'wall';
  return { ...museum, map: { ...museum.map, terrain }, fixtures: museum.fixtures.filter((f) => !shut.some((p) => same(p, f.pos))) };
}

export interface Win {
  crew: ThiefKind[];
  actions: Action[];
  replay: string;
  reading: HeistReading;
}

export interface MuseumFun {
  museum: string;
  /** Per crew: fastest win found and fastest win with the guards and night staff removed, in turns. */
  crews: { crew: ThiefKind[]; fastest: number | null; noGuards: number | null }[];
  /** The fastest win found for each distinct route. */
  wins: Win[];
  fastest: number | null;
  noGuards: number | null;
  searches: number;
  luck: { heists: number; won: number };
  /** The wins replayed with the police arriving early (3.6): for each number of turns early, how many go to the getaway. Absent when not measured. */
  chase?: Chase;
  /** The wins replayed with clumsy hands (3.11): how many still win. Absent when not measured. */
  clumsy?: Clumsy;
}

export interface Chase {
  /** Wins replayed. */
  wins: number;
  /** Per number of turns before the escape the police arrive (CHASE_EARLY): wins that go to the getaway, and those still won with clean runs. */
  early: { turns: number; getaways: number; won: number }[];
}

/** How many turns before each win's escape the chase row has the police arrive. */
export const CHASE_EARLY = [1, 2, 3];

/**
 * Replay a win with the chase on and the police arriving at the end of the
 * turn `turns` before the turn of the escape (3.6), then play every run clean.
 * Whether the heist goes to the getaway, and whether it is won.
 */
export function chaseHeist(museum: Museum, crew: ThiefKind[], actions: Action[], turns: number): { getaway: boolean; won: boolean } {
  const ends = actions.flatMap((a, i) => (a.kind === 'end' ? [i] : []));
  const at = ends[ends.length - turns];
  if (at === undefined) return { getaway: false, won: false };
  let state = newState(museum, crew, museum.map.id, { chase: true });
  for (const a of actions.slice(0, at)) state = step(state, a).state;
  if (state.status !== 'playing') return { getaway: false, won: false };
  // The countdown at its last turn: this end brings the police.
  state = step({ ...state, alarm: { police: 1, cause: state.alarm?.cause ?? 'night clock' } }, { kind: 'end' }).state;
  const getaway = state.status === 'getaway';
  while (state.status === 'getaway') state = step(state, legalActions(state)[0]!).state;
  return { getaway, won: state.status === 'won' };
}

function measureChase(museum: Museum, wins: Win[]): Chase {
  return {
    wins: wins.length,
    early: CHASE_EARLY.map((turns) => {
      const runs = wins.map((w) => chaseHeist(museum, w.crew, w.actions, turns));
      return { turns, getaways: runs.filter((r) => r.getaway).length, won: runs.filter((r) => r.won).length };
    }),
  };
}

export interface Clumsy {
  /** Wins replayed. */
  wins: number;
  /** Wins with at least one wired mini-game. */
  wired: number;
  /** Still won with every wired mini-game fumbled one past what it forgives. */
  kept: number;
}

/**
 * Replay a win with every wired mini-game fumbled one past what it forgives
 * (3.11), so each trips the alarm. The plan is played as written: it stops
 * when an action is no longer legal, as a person's plan would fail.
 */
export function clumsyHeist(museum: Museum, crew: ThiefKind[], actions: Action[]): { won: boolean; wired: boolean } {
  let state = newState(museum, crew, museum.map.id);
  let wired = false;
  for (const a of actions) {
    if (state.status !== 'playing') break;
    const c = challengeFor(state, a);
    const action = c?.wired ? { ...a, fumbles: c.forgiven + 1 } : a;
    wired ||= !!c?.wired;
    if (check(state, action) !== null) break;
    state = step(state, action).state;
  }
  return { won: state.status === 'won', wired };
}

function measureClumsy(museum: Museum, wins: Win[]): Clumsy {
  const out: Clumsy = { wins: wins.length, wired: 0, kept: 0 };
  for (const w of wins) {
    const r = clumsyHeist(museum, w.crew, w.actions);
    if (r.wired) out.wired += 1;
    if (r.won) out.kept += 1;
  }
  return out;
}

export interface FunOptions {
  /** Searches allowed when looking for more routes. */
  maxSearches?: number;
  /** Random bot heists for luck, rotating through the crews. */
  randomHeists?: number;
  /** Turn cap for the random bot. The night clock and police end its heists sooner on small museums. */
  randomTurns?: number;
}

/**
 * Plays the bots for measureMuseum. The fun command passes one that runs them
 * on worker threads; the report is the same whichever runner plays.
 */
export interface BotRunner {
  /** How many searches or random runs it plays at once. */
  parallel: number;
  /**
   * Of the jobs waiting, the one with the lowest `order` plays first, and
   * equal orders play in the order sent. A job aborted before it starts is
   * dropped and rejects; one already playing finishes.
   */
  search(start: State, options: SearchOptions, order?: number, signal?: AbortSignal): Promise<SearchResult>;
  fuzz(options: FuzzOptions, order?: number): Promise<FuzzReport>;
}

/** Plays everything here, one at a time, as soon as it is sent. */
export const inProcess: BotRunner = { parallel: 1, search: async (s, o) => searchHeist(s, o), fuzz: async (o) => fuzz(o) };

/**
 * The first item, in order, whose play gives a value, and how many items a
 * one-at-a-time loop would have played to find it. With `together` every item
 * is sent at once, ordered by its place in the list, and the ones after the
 * first value are aborted; otherwise each plays only after the one before fails.
 */
async function firstOf<T, V>(items: T[], play: (item: T, order: number, signal: AbortSignal) => Promise<V | null>, together: boolean): Promise<{ value: V | null; tried: number }> {
  const stop = new AbortController();
  const sent: Promise<V | null>[] = [];
  const send = (i: number) => (sent[i] ??= play(items[i]!, i, stop.signal).catch((e: unknown) => (stop.signal.aborted ? null : Promise.reject(e))));
  for (let i = 0; i < items.length; i++) {
    if (together) items.forEach((_, j) => send(j));
    const value = await send(i);
    if (value !== null) {
      stop.abort();
      return { value, tried: i + 1 };
    }
  }
  return { value: null, tried: items.length };
}

/** Play the search bot and the random bot on one museum with every crew given. */
export async function measureMuseum(museum: Museum, crews: ThiefKind[][], options: FunOptions = {}, run: BotRunner = inProcess): Promise<MuseumFun> {
  const o = { maxSearches: 60, randomHeists: 600, randomTurns: 30, ...options };
  const id = museum.map.id;
  const routes = new Map<string, Win>();
  const fastest = new Map<ThiefKind[], number>();
  let searches = 0;

  /** The win a search found with `crew` seated in this order, read on the real museum, or null. */
  const read = (crew: ThiefKind[], r: SearchResult): Win | null => {
    if (!r.won) return null;
    let reading: HeistReading;
    try {
      reading = readHeist(museum, crew, r.actions);
    } catch {
      return null; // a win with an entrance walled up can be illegal on the real museum
    }
    if (!reading.won) return null;
    return { crew, actions: r.actions, replay: encodeReplay({ seed: id, crew, actions: r.actions }), reading };
  };
  /** Count a win toward its route and toward `key`, the crew as listed. Wins are kept in the order a one-at-a-time run finds them. */
  const keep = (win: Win, key: ThiefKind[]) => {
    const have = routes.get(win.reading.route);
    if (!have || have.reading.turns > win.reading.turns) routes.set(win.reading.route, win);
    fastest.set(key, Math.min(fastest.get(key) ?? Infinity, win.reading.turns));
  };

  // The random heists need nothing from the searches, so they play last in
  // line and fill workers the searches leave idle, in small parts.
  const parts = run.parallel > 1 ? run.parallel * 3 : 1;
  const luck = Promise.all(
    Array.from({ length: parts }, (_, part) => {
      // Heist i plays crew i and seed 1 + i (fuzz's defaults), however the heists are split.
      const from = Math.floor((o.randomHeists * part) / parts);
      const to = Math.floor((o.randomHeists * (part + 1)) / parts);
      const turn = crews.map((_, i) => crews[(from + i) % crews.length]!);
      return run.fuzz({ museum, crews: turn, heists: to - from, maxTurns: o.randomTurns, seed: 1 + from }, Infinity);
    }),
  );

  const noGuards = new Map<ThiefKind[], number | null>();
  // Crew order decides who starts on which van tile, and seating is the
  // player's choice. Try the listed seating first and the others only when it
  // finds no win, so a crew wins if any seating does (Chaya, #99).
  // Waiting for night staff to pass is waiting too (#51), so staff go as well.
  const noGuardsBoard = { ...museum, guards: [], npcs: [] };
  // With workers, every seating is sent at once, but each crew's first
  // seating plays before any crew's second, and a crew's later seatings are
  // dropped once one wins, so few searches play that one at a time would not.
  const together = run.parallel > 1;
  const tries = await Promise.all(
    crews.map(async (crew) => {
      const seats = seatings(crew);
      const [unguarded, guarded] = await Promise.all([
        firstOf(seats, async (seat, order, signal) => {
          const r = await run.search(newState(noGuardsBoard, seat, id), {}, order, signal);
          return r.won ? r.state.turn : null;
        }, together),
        firstOf(seats, async (seat, order, signal) => read(seat, await run.search(newState(museum, seat, id), { exclude: [], maxTurns: SEARCH_TURNS }, order, signal)), together),
      ]);
      return { crew, unguarded, guarded };
    }),
  );
  const first = tries.map(({ crew, unguarded, guarded }) => {
    searches += unguarded.tried + guarded.tried;
    noGuards.set(crew, unguarded.value);
    if (guarded.value) keep(guarded.value, crew);
    return { crew, seat: guarded.value?.crew ?? crew, win: guarded.value };
  });

  const best = Math.min(...fastest.values());
  if (Number.isFinite(best)) {
    // More routes: each way in alone, then the same search with each skill a win used forbidden.
    const doors = exits(museum.map);
    const boards = [museum, ...(doors.length > 1 ? doors.map((d) => onlyEntrance(museum, d)) : [])];
    type Job = { crew: ThiefKind[]; seat: ThiefKind[]; board: number; exclude: string[] };
    const queue: Job[] = [];
    const seen = new Set<string>();
    const push = (job: Job) => {
      const k = `${job.crew}|${job.board}|${[...job.exclude].sort()}`;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(job);
      }
    };
    const skills = (win: Win) => [...new Set(win.actions.map((a) => a.kind))].filter((k) => !['move', 'end', 'take'].includes(k));
    for (const { crew, seat, win } of first) {
      seen.add(`${crew}|0|`); // searched above
      if (!win) continue;
      for (const k of skills(win)) push({ crew, seat, board: 0, exclude: [k] });
      for (let b = 1; b < boards.length; b++) push({ crew, seat, board: b, exclude: [] });
    }
    // A one-at-a-time run plays the first `budget` jobs of the queue, and a
    // job's follow-ups join its back. So every job known within the budget
    // will play: send each as soon as it is known, and read the results in
    // queue order.
    const budget = o.maxSearches - searches;
    const playing: Promise<SearchResult>[] = [];
    for (let i = 0; i < queue.length && i < budget; i++) {
      for (let j = playing.length; j < queue.length && j < budget; j++) {
        const job = queue[j]!;
        playing.push(run.search(newState(boards[job.board]!, job.seat, id), { exclude: job.exclude, maxTurns: best + ROUTE_WINDOW }));
      }
      const job = queue[i]!;
      searches += 1;
      const win = read(job.seat, await playing[i]!);
      if (!win) continue;
      keep(win, job.crew);
      for (const k of skills(win)) push({ ...job, exclude: [...job.exclude, k] });
    }
  }

  const played = await luck;
  const sum = (f: (p: (typeof played)[number]) => number) => played.reduce((n, p) => n + f(p), 0);
  const minOf = (xs: (number | null)[]) => {
    const n = xs.filter((x): x is number => x !== null);
    return n.length ? Math.min(...n) : null;
  };
  const crewRows = crews.map((crew) => ({ crew, fastest: fastest.get(crew) ?? null, noGuards: noGuards.get(crew) ?? null }));
  const wins = [...routes.values()].sort((a, b) => a.reading.turns - b.reading.turns || a.reading.route.localeCompare(b.reading.route));
  return {
    museum: id,
    crews: crewRows,
    wins,
    clumsy: measureClumsy(museum, wins),
    fastest: minOf(crewRows.map((c) => c.fastest)),
    noGuards: minOf(crewRows.map((c) => c.noGuards)),
    searches,
    luck: { heists: sum((p) => p.heists), won: sum((p) => p.outcomes.won) },
    chase: measureChase(museum, wins),
  };
}

export type Verdict = 'healthy' | 'out of range' | 'not yet measurable';

export interface MetricRow {
  metric: string;
  value: string;
  range: string;
  verdict: Verdict;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const pct = (n: number, of: number) => `${of ? ((n / of) * 100).toFixed(1) : '0'}%`;

/** The eight metrics for one museum, each checked against its healthy range. */
export function funMetrics(m: MuseumFun): MetricRow[] {
  const row = (metric: string, value: string, range: string, ok: boolean | null): MetricRow => ({
    metric,
    value,
    range,
    verdict: ok === null ? 'not yet measurable' : ok ? 'healthy' : 'out of range',
  });
  const thieves = allThieves();
  const rows: MetricRow[] = [];
  const letters = (crew: ThiefKind[]) => crew.map((k) => thieves.find((t) => t.kind === k)!.letter).join('');
  const won = m.crews.filter((c) => c.fastest !== null);

  rows.push(
    row(
      'Winnable',
      won.length ? `yes, ${won.length} of ${m.crews.length} crews: ${won.map((c) => `${letters(c.crew)} in ${c.fastest}`).join(', ')}` : 'no crew won',
      'every hand-made museum',
      won.length > 0,
    ),
  );

  const trios = m.crews.filter((c) => c.crew.length === 3);
  if (thieves.length < FULL_CREW) {
    rows.push(row('Crew spread', `needs all six thieves (#6 to #9); ${thieves.length} exist`, '6 to 14 trios win, every thief in at least two', null));
  } else {
    const wonTrios = trios.filter((c) => c.fastest !== null);
    const inTwo = thieves.every((t) => wonTrios.filter((c) => c.crew.includes(t.kind)).length >= 2);
    const most = TUTORIAL.has(m.museum) ? trios.length : 14;
    const range = most === 14 ? '6 to 14 trios win, every thief in at least two' : 'at least 6 trios win, every thief in at least two; every trio may win the tutorial';
    rows.push(row('Crew spread', `${wonTrios.length} of ${trios.length} trios win; every thief in two: ${inTwo ? 'yes' : 'no'}`, range, wonTrios.length >= 6 && wonTrios.length <= most && inTwo));
  }

  const near = m.fastest === null ? [] : m.wins.filter((w) => w.reading.turns <= m.fastest! + ROUTE_WINDOW);
  const ways = new Set(near.map((w) => w.reading.wayIn)).size;
  const minWays = TUTORIAL.has(m.museum) ? 1 : 2;
  rows.push(
    row(
      'Route spread',
      `${near.length} routes within ${ROUTE_WINDOW} turns of the fastest, ${ways} way${ways === 1 ? '' : 's'} in`,
      `at least 3 routes, at least ${minWays} way${minWays === 1 ? '' : 's'} in`,
      near.length >= 3 && ways >= minWays,
    ),
  );

  rows.push(row('Dominance', 'needs trios (#6 to #9) and generated museums (#10)', 'no trio above 80% or below 10%; every thief in a top-five trio', null));

  if (m.wins.length === 0) {
    rows.push(row('Close calls', 'no wins to read', 'median 1 to 4 per win; half of wins within 2 tiles', false));
  } else {
    const calls = median(m.wins.map((w) => w.reading.closeCalls));
    const tight = m.wins.filter((w) => w.reading.tightest !== null && w.reading.tightest <= CLOSE_CALL_TILES).length;
    rows.push(
      row(
        'Close calls',
        `median ${calls} per win over ${m.wins.length} wins; ${tight} of ${m.wins.length} get within ${CLOSE_CALL_TILES} tiles`,
        `median 1 to 4 per win; half of wins within ${CLOSE_CALL_TILES} tiles`,
        calls >= 1 && calls <= 4 && tight * 2 >= m.wins.length,
      ),
    );
  }

  const ghosts = m.wins.filter((w) => w.reading.ghost).length;
  rows.push(
    row(
      'Ghost rate',
      m.wins.length ? `${ghosts} of ${m.wins.length} wins are ghosts (${pct(ghosts, m.wins.length)})` : 'no wins to read',
      '30% to 70% of wins are ghosts; ghost possible in 80% of museums',
      m.wins.length ? ghosts * 10 >= m.wins.length * 3 && ghosts * 10 <= m.wins.length * 7 : false,
    ),
  );

  const waiting = m.fastest !== null && m.noGuards !== null ? m.fastest - m.noGuards : null;
  rows.push(
    row(
      'Waiting',
      waiting === null ? 'no win to compare' : `${waiting} turn${waiting === 1 ? '' : 's'} (fastest ${m.fastest}, ${m.noGuards} with no guards or staff)`,
      '2 to 6 turns',
      waiting !== null && waiting >= 2 && waiting <= 6,
    ),
  );
  // Andy's target (#31). The hand-made museums are the tutorial (SPEC 6.1), so a
  // short heist there is only flagged; the pull request check fails only on Winnable.
  const length = m.wins.length ? median(m.wins.map((w) => w.reading.turns)) : null;
  rows.push(
    row(
      'Heist length',
      length === null ? 'no wins to read' : `median ${length} turns over ${m.wins.length} wins`,
      `median 18 to 25 turns${handMadeIds.includes(m.museum) ? '; flagged only on tutorial museums' : ''}`,
      length !== null && length >= 18 && length <= 25,
    ),
  );
  const left = m.wins.length ? median(m.wins.map((w) => w.reading.clockLeft)) : null;
  rows.push(
    row(
      'Heist length: night clock',
      left === null ? 'no wins to read' : `median ${left} turns left over ${m.wins.length} wins`,
      '5 to 10 turns left on the night clock',
      left !== null && left >= 5 && left <= 10,
    ),
  );

  // 3.11: wired mini-games are where clumsy hands cost something. The bots play
  // clean hands, so this replays their wins with every wired mini-game
  // fumbled into a trip; real fumbles come from recorded playtests.
  const k = m.clumsy ?? { wins: 0, wired: 0, kept: 0 };
  rows.push(
    row(
      'Clumsy hands',
      !m.clumsy ? 'not measured' : k.wins
        ? `${k.kept} of ${k.wins} wins kept (${pct(k.kept, k.wins)}); ${k.wired} touch a wired mini-game`
        : 'no wins to read',
      '20% to 60% of wins kept',
      !m.clumsy ? null : k.wins ? k.kept * 5 >= k.wins && k.kept * 5 <= k.wins * 3 : false,
    ),
    row('Clumsy hands: playtests', 'no recorded playtest replays yet', 'wired trips read from playtest replays (their f fields)', null),
  );

  rows.push(row('Luck', `${m.luck.won} of ${m.luck.heists} random heists won (${pct(m.luck.won, m.luck.heists)})`, 'under 2%', m.luck.won / Math.max(1, m.luck.heists) < 0.02));
  // 3.6: whether the getaway chase gives a late crew a chance. Each win replays with the police
  // arriving a few turns before the escape, runs played clean; real hands come from playtests.
  const c = m.chase;
  rows.push(
    row(
      'Chase',
      !c ? 'not measured' : c.wins
        ? c.early.map((e) => `police ${e.turns} turn${e.turns > 1 ? 's' : ''} early: ${e.getaways} of ${c.wins} wins reach the getaway, ${e.won} won`).join('; ')
        : 'no wins to read',
      'no range set yet: read with playtests',
      null,
    ),
  );
  return rows;
}

/** The crew as listed, then every other order of it. */
export function seatings(crew: ThiefKind[]): ThiefKind[][] {
  const out: ThiefKind[][] = [];
  const place = (left: ThiefKind[], seated: ThiefKind[]) => {
    if (left.length === 0) return void out.push(seated);
    left.forEach((k, i) => place([...left.slice(0, i), ...left.slice(i + 1)], [...seated, k]));
  };
  place(crew, []);
  return out;
}
