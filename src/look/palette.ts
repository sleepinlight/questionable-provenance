// The Blueprint palette (SPEC.md section 8), the one home of every colour the
// interface and both board views share. Amber marks watched tiles, warnings
// and the crew's notes; red is kept for lasers and the alarm; the crew are the
// only other saturated colour.
//
// The interface's CSS reads these as :root variables (cssVariables below),
// which vite.config.ts writes into index.html at build time, so a colour is
// written only here.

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
  /** Near-black navy: outlines and lettering on pieces, and dark details on the 3D model. */
  outline: '#1a2238',
} as const;

/**
 * Paper: the info card and crew bar (issue #25), off-white with ink text, so
 * they stand apart from the navy sheet in both views.
 */
export const PAPER = {
  paper: '#efe8da',
  dim: '#d9d1c0',
  tile: '#f8f4ea',
  ink: '#1f2638',
  muted: '#5d6475',
  /** Burnt orange on paper: tagline, loud marks and warnings. */
  mark: '#b0521a',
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
  return THIEF_COLOURS[kind] ?? INK_HEX;
}

/** rgba() string for the ink colour at this opacity. */
export function ink(alpha: number): string {
  return `rgba(${PALETTE.ink},${alpha})`;
}

/** The ink colour as #rrggbb, for code that mixes hex colours (portraits). */
const INK_HEX = `#${PALETTE.ink.split(',').map((c) => Number(c).toString(16).padStart(2, '0')).join('')}`;

/** "r, g, b" of a #rrggbb colour, for CSS rgba(var(--x-rgb), alpha). */
function rgbOf(hex: string): string {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
}

/** The shared colours as a CSS :root rule, for the interface's stylesheets. */
export function cssVariables(): string {
  const vars: Record<string, string> = {
    page: PALETTE.page,
    sheet: PALETTE.sheet,
    ink: `rgb(${PALETTE.ink})`,
    'ink-rgb': PALETTE.ink,
    'page-rgb': rgbOf(PALETTE.page),
    note: PALETTE.note,
    alarm: PALETTE.alarm,
    paper: PAPER.paper,
    'paper-rgb': rgbOf(PAPER.paper),
    'paper-dim': PAPER.dim,
    'paper-tile': PAPER.tile,
    'paper-ink': PAPER.ink,
    'paper-ink-rgb': rgbOf(PAPER.ink),
    'paper-muted': PAPER.muted,
    'paper-mark': PAPER.mark,
  };
  return `:root{${Object.entries(vars).map(([k, v]) => `--${k}:${v};`).join('')}}`;
}
