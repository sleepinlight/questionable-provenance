// What the interface, the crew card and both board views share about how the
// game looks: colours, motion and the heist screen's panel sizes. The views
// import from here, never from src/ui or src/crew.

export { SHEET_NAVY, PALETTE, PAPER, thiefColour, ink, cssVariables } from './palette.ts';
export { MOTION, walkMs, walkProgress, crowdOffset, crowdOffsets } from './motion.ts';
export { joins, type Joins } from './joins.ts';

/**
 * CSS pixels the heist screen's panels cover along each edge of the board:
 * the top bar, the side panel on the right, and the crew bar with the info
 * card along the bottom (--dock in src/ui/heist.css, plus margins). Both
 * views frame the board in the rest; change these with heist.css. The board
 * is framed for the open card; hiding it (C) only uncovers more of the sheet.
 */
export const PANELS = { top: 56, right: 310, bottom: 156, left: 0 } as const;
