// The night clock and the alarm (SPEC.md 3.2 and 3.6): how long each runs on
// a map, starting the alarm, and where hunting guards sweep when nobody has
// seen a thief.

import { add, DIRS } from './grid.ts';
import { FULL_SIZE, NIGHT_CLOCK, POLICE_COUNTDOWN } from './tuning.ts';
import type { Alarm, AlarmCause, MuseumMap, Point, SimEvent, State, Terrain } from './types.ts';

const scaled = (full: number, map: MuseumMap) => Math.max(1, Math.round((full * (map.width + map.height)) / FULL_SIZE));

/** Turns on the night clock at the start of a heist on this map (3.2): the museum's own count, or scaled by size. */
export function nightClock(map: MuseumMap): number {
  return map.clock ?? scaled(NIGHT_CLOCK, map);
}

/** True once the police have arrived (3.6): the countdown has run out. Takes state.alarm or a view's alarm. */
export function policeHere(alarm: Alarm | null): boolean {
  return alarm !== null && alarm.police <= 0;
}

/** Turns from the alarm to the police arriving on this map (3.6). */
export function policeCountdown(map: MuseumMap): number {
  return scaled(POLICE_COUNTDOWN, map);
}

const OUTSIDE = new Set<Terrain>(['ground', 'street', 'van']);

/** True for a floor tile with the grounds next to it: a way in, such as a door or window to the outside. */
export function opensOutside(map: MuseumMap, p: Point): boolean {
  if (map.terrain[p.y * map.width + p.x] !== 'floor') return false;
  return DIRS.some((d) => {
    const q = add(p, d);
    return q.x >= 0 && q.y >= 0 && q.x < map.width && q.y < map.height && OUTSIDE.has(map.terrain[q.y * map.width + q.x] as Terrain);
  });
}

/** Floor tiles with the grounds next to them: the doors and windows to the outside, in reading order. */
export function exits(map: MuseumMap): Point[] {
  const out: Point[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) if (opensOutside(map, { x, y })) out.push({ x, y });
  }
  return out;
}

/** Where a hunting guard with no sighting to chase goes, in order: the target, then each door and window to the outside (3.6). */
export function sweepGoals(map: MuseumMap): Point[] {
  return [map.targetAt, ...exits(map)];
}

/**
 * The one way the alarm starts, whatever the trigger: emits one alarm event,
 * which anything that reacts to the alarm can hook onto. Start the alarm, if it is not already on. `at` is what started it, for the
 * event. Every guard who is up hunts, heading for `chase` when a thief was
 * seen there, otherwise sweeping.
 */
export function raiseAlarm(
  state: State,
  emit: (e: SimEvent) => void,
  cause: AlarmCause,
  by: string | null,
  at: Point | null,
  chase: Point | null = at,
): void {
  if (state.alarm) return;
  state.alarm = { police: policeCountdown(state.map), cause };
  const sweep = sweepGoals(state.map);
  for (const g of state.guards) {
    if (g.subdued) continue;
    g.mode = 'hunt';
    g.sweep = 0;
    g.investigate = chase ? { ...chase } : { ...(sweep[0] as Point) };
  }
  emit({ type: 'alarm', cause, by, at: at && { ...at } });
}
