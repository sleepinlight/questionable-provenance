// The viability check (SPEC.md 6.2 steps 3 to 5): which trios have a clean
// answer to every obstacle on some route from the van to the target and
// back, judged on the full truth.
//
// The graph is the museum's tiles: walls, furniture and closed obstacles cut
// it, and a thief's way through grows as the crew answers obstacles. Who
// answers what comes from the rules, never from a list kept here:
//   - passing an obstacle that stops others (passable: the Acrobat over a
//     lit laser line),
//   - being ignored by a watcher (concealedFrom: the disguised Grifter),
//   - a quiet action that leaves no evidence and changes a fixture, from
//     wherever the thief can stand to do it (cleanWorks: a picked lock, a
//     camera looped from its terminal), which then counts for the whole crew,
//   - a quiet action that moves the thief past walls (a vent, a skylight).
// Guards and night staff are left out: every guard has a fallback anyone can
// use (a knock, or waiting), and the bot confirmation plays them. A heavy
// target asks only for a thief who can carry it: the slow carry is quiet and
// leaves no evidence, so the Muscle is not needed for every sculpture. Waiting out
// a camera's sweep or a laser's cycle is a fallback, so every tile a camera
// watches at any point of its sweep counts, and lasers count while lit.

import {
  add,
  allMechanics,
  allThieves,
  allWatches,
  cleanWorks,
  concealedFrom,
  crewKey,
  crewSize,
  DIRS,
  evidenceAt,
  exits,
  check,
  inBounds,
  newState,
  passable,
  same,
  step,
  terrainAt,
  thiefDef,
} from '../sim/index.ts';
import type { CleanWork, Museum, Point, State, ThiefKind } from '../sim/index.ts';

/** A way in: a door to the grounds, or a move from the grounds past the walls such as a climb. */
export interface Entrance {
  name: string;
  at: Point;
}

export interface Viability {
  entrances: Entrance[];
  /** Trios with a clean route, each sorted by thief order. */
  passing: ThiefKind[][];
  /** For each passing trio (crewKey), the entrances it has a clean route through on its own. */
  ways: Map<string, string[]>;
  /** For each entrance, the obstacle kinds on the least guarded route from it to the target. */
  mix: Map<string, string[]>;
  /** Why the museum fails 6.2 step 5, or empty when it passes. */
  problems: string[];
}

/** Trios that pass: the step 5 range, inclusive. */
export const PASSING = [6, 14] as const;
/** Each thief appears in at least this many passing trios. */
export const EACH_THIEF = 2;

interface Hop {
  from: number;
  to: number;
  kind: string;
}

const OUTSIDE_TERRAIN = new Set(['ground', 'street', 'van']);

/** Judge the museum. `names` may name ways in by their tile ("x,y"), such as "front door". */
export function viability(museum: Museum, names: ReadonlyMap<string, string> = new Map()): Viability {
  const kinds = allThieves().map((t) => t.kind);
  const trios = combos(kinds, crewSize(museum));
  const start = newState(museum, trios[0]!, museum.map.id);
  const base: State = { ...start, guards: [], npcs: [] };
  const { map } = base;
  const index = (p: Point) => p.y * map.width + p.x;
  const point = (i: number): Point => ({ x: i % map.width, y: Math.floor(i / map.width) });

  // Tiles each watcher covers at any point of its cycle: four security phases with the crew safe in the van.
  const watchedBy = new Map<number, Set<string>>();
  let s = base;
  for (let k = 0; k < 4 && s.status === 'playing'; k++) {
    for (const w of allWatches(s)) for (const p of w.tiles) watchedBy.set(index(p), new Set([...(watchedBy.get(index(p)) ?? []), w.by]));
    s = step(s, { kind: 'end' }).state;
  }
  const watchers = new Set([...watchedBy.values()].flatMap((x) => [...x]));
  const ignores = new Map(kinds.map((k) => [k, new Set([...watchers].filter((by) => concealedFrom(base, { kind: k, pos: base.crew[0]!.pos, ap: 2 }, by)))]));
  const works = cleanWorks(base);

  // Quiet moves past walls with a thief's own action, from a fixture's tile: a vent, a climb point, a skylight.
  const hops = new Map<ThiefKind, Hop[]>(kinds.map((k) => [k, []]));
  const own = allMechanics().flatMap((m) => m.actions ?? []);
  for (const k of kinds) {
    const mine = own.filter((a) => a.thieves?.includes(k) && a.noise === undefined);
    for (const f of base.fixtures) {
      if (mine.length === 0 || !passable(base, f.pos, { type: 'thief', kind: k })) continue;
      const probe: State = { ...base, crew: [{ kind: k, pos: { ...f.pos }, ap: 2 }] };
      const evidence = evidenceAt(probe).length;
      for (const def of mine) {
        for (const a of def.options(probe, probe.crew[0]!)) {
          if (a.path || check(probe, a) !== null) continue;
          const next = step(probe, a).state;
          const to = next.crew.find((t) => t.kind === k)?.pos;
          if (next.status === 'playing' && to && !same(to, f.pos) && evidenceAt(next).length <= evidence) hops.get(k)!.push({ from: index(f.pos), to: index(to), kind: f.kind });
        }
      }
    }
  }

  const outside = (i: number) => OUTSIDE_TERRAIN.has(terrainAt(map, point(i)));
  const doorsOut = exits(map);
  const entrances: Entrance[] = [
    ...doorsOut.map((p) => ({ name: names.get(`${p.x},${p.y}`) ?? `door ${p.x},${p.y}`, at: p })),
    ...[...new Map(kinds.flatMap((k) => hops.get(k)!).filter((h) => outside(h.from) && !outside(h.to)).map((h) => [h.from, h])).values()].map((h) => ({
      name: names.get(`${point(h.from).x},${point(h.from).y}`) ?? `${h.kind} ${point(h.from).x},${point(h.from).y}`,
      at: point(h.from),
    })),
  ];

  const target = museum.targetAt;
  const sealed = base.fixtures.filter((f) => same(f.pos, target)).map((f) => f.id);
  const vanTiles = museum.vans.flat().map(index);

  // Where each thief can walk with these fixtures answered, cached: it depends on the thief, the answers and the way in, never on the rest of the crew.
  const fixturesOn = new Map<number, string[]>();
  for (const f of base.fixtures) fixturesOn.set(index(f.pos), [...(fixturesOn.get(index(f.pos)) ?? []), f.id]);
  const open = new Map(kinds.map((k) => [k, map.terrain.map((_, i) => passable(base, point(i), { type: 'thief', kind: k }))]));
  const exitTile = map.terrain.map(() => false);
  for (const p of doorsOut) exitTile[index(p)] = true;
  const hopsFrom = new Map(kinds.map((k) => [k, new Map<number, number[]>()]));
  for (const k of kinds) for (const h of hops.get(k)!) hopsFrom.get(k)!.set(h.from, [...(hopsFrom.get(k)!.get(h.from) ?? []), h.to]);
  const openWithout = new Map<string, boolean>();
  const reachMemo = new Map<string, Set<number>>();
  const reachFor = (k: ThiefKind, cleared: Set<string>, only: Entrance | null): Set<number> => {
    const memo = `${k}|${only?.name ?? ''}|${[...cleared].sort().join(',')}`;
    const known = reachMemo.get(memo);
    if (known) return known;
    const me = { type: 'thief', kind: k } as const;
    const walkable = (i: number) => {
      const gone = (fixturesOn.get(i) ?? []).filter((id) => cleared.has(id));
      if (gone.length === 0) return open.get(k)![i]!;
      const m = `${k}|${i}|${gone.join(',')}`;
      if (!openWithout.has(m)) openWithout.set(m, passable({ ...base, fixtures: base.fixtures.filter((f) => !gone.includes(f.id)) }, point(i), me));
      return openWithout.get(m)!;
    };
    const shut = (i: number) => {
      if (exitTile[i] && only && i !== onlyAt) return true;
      if (!walkable(i)) return true;
      const by = watchedBy.get(i);
      return by !== undefined && [...by].some((w) => !cleared.has(w) && !ignores.get(k)!.has(w));
    };
    const onlyAt = only ? index(only.at) : -1;
    const seen = new Set<number>(vanTiles);
    const frontier = [...vanTiles];
    const w = map.width;
    while (frontier.length > 0) {
      const i = frontier.pop()!;
      const x = i % w;
      const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const to of hopsFrom.get(k)!.get(i) ?? []) if (!(only && outside(i) && !outside(to) && i !== onlyAt)) next.push(to);
      for (const j of next) {
        if (j < 0 || j >= map.terrain.length || seen.has(j) || shut(j)) continue;
        seen.add(j);
        frontier.push(j);
      }
    }
    reachMemo.set(memo, seen);
    return seen;
  };

  /** Does this trio have a clean route, entering only by `only` when given? Answers grow until nothing new opens. */
  const passes = (trio: ThiefKind[], only: Entrance | null): boolean => {
    const cleared = new Set<string>();
    for (;;) {
      const reach = new Map(trio.map((k) => [k, reachFor(k, cleared, only)]));
      const fresh = works.filter((w: CleanWork) => !cleared.has(w.fixture) && trio.includes(w.thief) && reach.get(w.thief)!.has(index(w.from)));
      if (fresh.length === 0) {
        if (sealed.some((id) => !cleared.has(id))) return false;
        // A heavy target needs a thief who can carry it at all: anyone but the Muscle carries it slowly, which is quiet and leaves no evidence.
        const carriers = trio.filter((k) => thiefDef(k).heavy !== 'none');
        return carriers.some((k) => DIRS.some((d) => reach.get(k)!.has(index(add(target, d)))));
      }
      for (const w of fresh) cleared.add(w.fixture);
    }
  };

  const passing = trios.filter((t) => passes(t, null));
  const ways = new Map(passing.map((t) => [crewKey(t), entrances.filter((e) => passes(t, e)).map((e) => e.name)]));
  const mix = new Map(entrances.map((e) => [e.name, routeMix(base, e, watchedBy, works, hops, index, point, outside)]));

  const problems: string[] = [];
  if (passing.length < PASSING[0] || passing.length > PASSING[1]) problems.push(`${passing.length} trios pass, not ${PASSING[0]} to ${PASSING[1]}`);
  for (const k of kinds) {
    const n = passing.filter((t) => t.includes(k)).length;
    if (n < EACH_THIEF) problems.push(`${thiefDef(k).name} is in ${n} passing trios`);
  }
  const used = new Set([...ways.values()].flat());
  if (used.size < 2) problems.push(`passing trios use ${used.size} way in`);
  const mixes = entrances.filter((e) => mix.get(e.name)!.length > 0 || used.has(e.name)).map((e) => mix.get(e.name)!.join('+'));
  if (new Set(mixes).size !== mixes.length) problems.push(`two ways in share an obstacle mix (${mixes.join(', ')})`);
  return { entrances, passing, ways, mix, problems };
}

/**
 * The obstacle kinds on the route from this entrance to the target that
 * meets the fewest of them (6.2 step 4), for anyone with any answer.
 */
function routeMix(
  base: State,
  e: Entrance,
  watchedBy: Map<number, Set<string>>,
  works: CleanWork[],
  hops: Map<ThiefKind, Hop[]>,
  index: (p: Point) => number,
  point: (i: number) => Point,
  outside: (i: number) => boolean,
): string[] {
  const { map } = base;
  const kinds = allThieves().map((t) => t.kind);
  const answered = new Set(works.map((w) => w.fixture));
  const fixturesAt = (i: number) => base.fixtures.filter((f) => index(f.pos) === i);
  const kindOf = (id: string) => base.fixtures.find((f) => f.id === id)?.kind ?? id;
  // What stands in the way on a tile, or null when nobody can pass it at all.
  const memo = new Map<number, string[] | null>();
  const obstacles = (i: number): string[] | null => {
    if (!memo.has(i)) memo.set(i, obstaclesAt(i));
    return memo.get(i)!;
  };
  const obstaclesAt = (i: number): string[] | null => {
    const p = point(i);
    const open = kinds.filter((k) => passable(base, p, { type: 'thief', kind: k }));
    const fs = fixturesAt(i);
    if (open.length === 0 && !fs.some((f) => answered.has(f.id))) return null;
    const out: string[] = open.length === kinds.length ? [] : fs.map((f) => f.kind);
    for (const by of watchedBy.get(i) ?? []) out.push(kindOf(by));
    return out;
  };
  const allHops = [...hops.values()].flat();
  const start = index(e.at);
  const best = new Map<number, { cost: number; kinds: string[] }>([[start, { cost: 0, kinds: obstacles(start) ?? [] }]]);
  // Cheapest first: one bucket per obstacle count.
  const buckets: number[][] = [[start]];
  const goal = new Set(DIRS.map((d) => add(map.targetAt, d)).filter((q) => inBounds(map, q)).map(index));
  for (let c = 0; c < buckets.length; c++) {
    for (const i of buckets[c] ?? []) {
      const here = best.get(i)!;
      if (here.cost !== c) continue;
      if (goal.has(i)) return [...new Set(here.kinds)].sort();
      const p = point(i);
      const next: { j: number; extra: string[] }[] = [];
      for (const d of DIRS) {
        const q = add(p, d);
        if (!inBounds(map, q) || outside(index(q))) continue;
        const o = obstacles(index(q));
        if (o) next.push({ j: index(q), extra: o });
      }
      for (const h of allHops) if (h.from === i && !outside(h.to)) next.push({ j: h.to, extra: [h.kind] });
      for (const { j, extra } of next) {
        const cost = c + extra.length;
        if ((best.get(j)?.cost ?? Infinity) <= cost) continue;
        best.set(j, { cost, kinds: [...here.kinds, ...extra] });
        (buckets[cost] ??= []).push(j);
      }
    }
  }
  return [];
}

function combos<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((x, i) => combos(items.slice(i + 1), size - 1).map((rest) => [x, ...rest]));
}
