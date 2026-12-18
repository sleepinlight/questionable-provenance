// The Blueprint palette (SPEC.md section 8), shared by the interface and the
// views. Amber marks watched tiles, warnings and the crew's notes; red is kept
// for lasers and the alarm; the crew are the only other saturated colour.

import type { ThiefKind } from '../sim/index.ts';

/** The navy of the blueprint sheet. */
export const SHEET_NAVY = '#12264a';

export const PALETTE = {
  page: '#070d1c',
  sheet: SHEET_NAVY,
  /** Floor of a surveyed room. */
  seen: '#24467f',
  /** Off-white linework, as r,g,b for rgba(). */
  ink: '233,228,216',
  note: '#f5a524',
  alarm: '#e5484d',
  guard: '#5a6c98',
} as const;

const THIEF_COLOURS: Record<string, string> = {
  muscle: '#ff6f5c',
  safecracker: '#b48cff',
  forger: '#f3b83d',
  hacker: '#57d16b',
  acrobat: '#3cc9b6',
  grifter: '#ff8fc7',
};

export function thiefColour(kind: ThiefKind): string {
  return THIEF_COLOURS[kind] ?? '#e9e4d8';
}

/** rgba() string for the ink colour at this opacity. */
export function ink(alpha: number): string {
  return `rgba(${PALETTE.ink},${alpha})`;
}
