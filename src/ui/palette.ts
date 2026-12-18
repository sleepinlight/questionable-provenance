// The Blueprint palette (SPEC.md section 8), shared by the interface and both
// views. Amber marks watched tiles, warnings and the crew's notes; red is kept
// for lasers and the alarm; the crew are the only other saturated colour.
//
// The interface's CSS has the same colours as variables in style.css :root;
// change a colour in both places.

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
  /** Hedges on the grounds: cover, so drawn solid. */
  hedge: '#2c4a72',
} as const;

/** Each thief's body colour: their clothes in the portraits (src/crew) and their piece on the board. */
const THIEF_COLOURS: Record<string, string> = {
  muscle: '#ff6f5c',
  safecracker: '#a98bff',
  forger: '#f3b83d',
  hacker: '#5b9dff',
  acrobat: '#3cc9b6',
  grifter: '#e98fc0',
};

export function thiefColour(kind: ThiefKind): string {
  return THIEF_COLOURS[kind] ?? '#e9e4d8';
}

/** rgba() string for the ink colour at this opacity. */
export function ink(alpha: number): string {
  return `rgba(${PALETTE.ink},${alpha})`;
}
