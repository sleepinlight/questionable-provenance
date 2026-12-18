// Fun metrics (issue #27): numbers the bots can measure that stand in for "is
// it fun", per museum, with the healthy ranges from the team's Fun metrics
// artifact. They are proxies; only playtests say whether a museum is fun.
//
// The search bot finds one win per search, so routes are found by searching
// again with one way in left open, or with a skill the last win used
// forbidden. Every win is replayed on the real museum and read from there.

import { allThieves, challengeFor, check, encodeReplay, exits, handMadeIds, newState, same, step } from '../sim/index.ts';
import type { Action, Museum, Point, ThiefKind } from '../sim/index.ts';
import { fuzz } from './random.ts';
import { searchHeist } from './search.ts';

/** A guard move that passes within this many tiles of a thief is a close call. */
export const CLOSE_CALL_TILES = 2;
/** A route counts toward route spread when it wins within this many turns of the fastest win. */
export const ROUTE_WINDOW = 3;
/** Turn cap for the first search with each crew, the search bot's own default. */
const SEARCH_TURNS = 40;
/** Thieves SPEC section 4 plans; crew spread and dominance need them all. */
const FULL_CREW = 6;
/** Museum 1 is the tutorial and may have one way in (Fun metrics artifact). */
const ONE_WAY_IN_OK = new Set(['museum-1']);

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
  /** The wins replayed with clumsy hands (3.11): how many still win, and how many of those stay ghosts. Absent when not measured. */
  clumsy?: Clumsy;
}

export interface Clumsy {
  /** Wins replayed. */
  wins: number;
  /** Wins with at least one wired mini-game. */
  wired: number;
  /** Still won with every wired mini-game fumbled one past what it forgives. */
  kept: number;
  /** Of those, wins with no alarm. */
  ghosts: number;
}

/**
 * Replay a win with every wired mini-game fumbled one past what it forgives
 * (3.11), so each trips the alarm. The plan is played as written: it stops
 * when an action is no longer legal, as a person's plan would fail.
 */
export function clumsyHeist(museum: Museum, crew: ThiefKind[], actions: Action[]): { won: boolean; ghost: boolean; wired: boolean } {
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
  return { won: state.status === 'won', ghost: state.alarm === null, wired };
}

function measureClumsy(museum: Museum, wins: Win[]): Clumsy {
  const out: Clumsy = { wins: wins.length, wired: 0, kept: 0, ghosts: 0 };
  for (const w of wins) {
    const r = clumsyHeist(museum, w.crew, w.actions);
    if (r.wired) out.wired += 1;
    if (r.won) out.kept += 1;
    if (r.won && r.ghost) out.ghosts += 1;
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

/** Play the search bot and the random bot on one museum with every crew given. */
export function measureMuseum(museum: Museum, crews: ThiefKind[][], options: FunOptions = {}): MuseumFun {
  const o = { maxSearches: 60, randomHeists: 600, randomTurns: 30, ...options };
  const id = museum.map.id;
  const routes = new Map<string, Win>();
  const fastest = new Map<ThiefKind[], number>();
  let searches = 0;

  /** Search with `crew` seated in this order; results count for `key`, the crew as listed. */
  const search = (crew: ThiefKind[], board: Museum, exclude: string[], maxTurns: number, key = crew): Win | null => {
    searches += 1;
    const r = searchHeist(newState(board, crew, id), { exclude, maxTurns });
    if (!r.won) return null;
    let reading: HeistReading;
    try {
      reading = readHeist(museum, crew, r.actions);
    } catch {
      return null; // a win with an entrance walled up can be illegal on the real museum
    }
    if (!reading.won) return null;
    const win = { crew, actions: r.actions, replay: encodeReplay({ seed: id, crew, actions: r.actions }), reading };
    const have = routes.get(reading.route);
    if (!have || have.reading.turns > reading.turns) routes.set(reading.route, win);
    fastest.set(key, Math.min(fastest.get(key) ?? Infinity, reading.turns));
    return win;
  };

  const noGuards = new Map<ThiefKind[], number | null>();
  // Crew order decides who starts on which van tile, and seating is the
  // player's choice. Try the listed seating first and the others only when it
  // finds no win, so a crew wins if any seating does (Chaya, #99).
  // Waiting for night staff to pass is waiting too (#51), so staff go as well.
  const noGuardsBoard = { ...museum, guards: [], npcs: [] };
  const first = crews.map((crew) => {
    let unguarded: number | null = null;
    for (const seat of seatings(crew)) {
      searches += 1;
      const r = searchHeist(newState(noGuardsBoard, seat, id));
      if (r.won) {
        unguarded = r.state.turn;
        break;
      }
    }
    noGuards.set(crew, unguarded);
    for (const seat of seatings(crew)) {
      const win = search(seat, museum, [], SEARCH_TURNS, crew);
      if (win) return { crew, seat, win };
    }
    return { crew, seat: crew, win: null };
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
    for (let job = queue.shift(); job && searches < o.maxSearches; job = queue.shift()) {
      const win = search(job.seat, boards[job.board]!, job.exclude, best + ROUTE_WINDOW, job.crew);
      if (win) for (const k of skills(win)) push({ ...job, exclude: [...job.exclude, k] });
    }
  }

  const r = fuzz({ museum, crews, heists: o.randomHeists, maxTurns: o.randomTurns });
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
    luck: { heists: r.heists, won: r.outcomes.won },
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
    rows.push(row('Crew spread', `${wonTrios.length} of ${trios.length} trios win; every thief in two: ${inTwo ? 'yes' : 'no'}`, '6 to 14 trios win, every thief in at least two', wonTrios.length >= 6 && wonTrios.length <= 14 && inTwo));
  }

  const near = m.fastest === null ? [] : m.wins.filter((w) => w.reading.turns <= m.fastest! + ROUTE_WINDOW);
  const ways = new Set(near.map((w) => w.reading.wayIn)).size;
  const minWays = ONE_WAY_IN_OK.has(m.museum) ? 1 : 2;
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
  const k = m.clumsy ?? { wins: 0, wired: 0, kept: 0, ghosts: 0 };
  rows.push(
    row(
      'Clumsy hands',
      !m.clumsy ? 'not measured' : k.wins
        ? `${k.kept} of ${k.wins} wins kept (${pct(k.kept, k.wins)}), ${k.ghosts} of them ghosts (${pct(k.ghosts, k.kept)}); ${k.wired} touch a wired mini-game`
        : 'no wins to read',
      'at least two thirds of wins kept; 30% to 70% of those are ghosts (above about 90%: wiring too light)',
      !m.clumsy ? null : k.wins ? k.kept * 3 >= k.wins * 2 && k.ghosts * 10 >= k.kept * 3 && k.ghosts * 10 <= k.kept * 7 : false,
    ),
    row('Clumsy hands: playtests', 'no recorded playtest replays yet', 'wired trips read from playtest replays (their f fields)', null),
  );

  rows.push(row('Luck', `${m.luck.won} of ${m.luck.heists} random heists won (${pct(m.luck.won, m.luck.heists)})`, 'under 2%', m.luck.won / Math.max(1, m.luck.heists) < 0.02));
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
