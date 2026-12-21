// Every number in SPEC.md sections 3 and 4 lives here. Numbers marked "chosen"
// are not in the spec; issue #2's report lists them.

/** Action points per thief per turn (3.2). */
export const AP_PER_TURN = 2;
/** AP for a move or a skill unless stated (3.2). */
export const ACTION_AP = 1;

/** Thieves the player picks for a heist: 3 of 6 (section 4). */
export const CREW_SIZE = 3;

/** Move range per thief (section 4). */
export const MOVE = {
  muscle: 3,
  safecracker: 4,
  forger: 4,
  hacker: 4,
  acrobat: 5,
  grifter: 4,
} as const;

/** Move range of anyone but the Muscle carrying heavy loot (3.8). */
export const HEAVY_CARRY_MOVE = 2;
/** Muscle drags a body at this move (section 4). */
export const DRAG_MOVE = 2;
/** Safecracker's lock pick takes the whole turn (section 4). */
export const PICK_AP = 2;
/** Safecracker opening the case that holds the target takes the whole turn (section 4). */
export const CRACK_TARGET_AP = 2;
/** Forger's swap (section 4). */
export const SWAP_AP = 2;

/** Guard vision cone: 90 degrees, this many tiles long (3.3). */
export const GUARD_SIGHT = 5;
/** Camera cone length (3.3). */
export const CAMERA_SIGHT = 6;
/** A guard this close gets a close look (3.3). */
export const CLOSE_LOOK = 2;
/** A viewer this close sees over a bench or display island; further away, the tile behind it is hidden (3.3). */
export const LOW_COVER_RANGE = 3;

/** Tiles a guard walks per security phase on patrol. Chosen. */
export const GUARD_PATROL_MOVE = 2;
/** Tiles a guard walks per security phase toward a noise. Chosen. */
export const GUARD_INVESTIGATE_MOVE = 2;
/** Tiles a hunting guard moves per turn (3.6). */
export const GUARD_HUNT_MOVE = 4;
/** Tiles night staff walk per security phase along their route (section 5). Chosen: a cleaner's pace, under a patrolling guard's. */
export const STAFF_MOVE = 1;

/** Noise radius in tiles by cause (3.4). */
export const NOISE = {
  force: 6,
  smash: 5,
  knock: 4,
  /** Breaking a window (#228). Chosen: as loud as forcing a door. */
  window: 6,
} as const;

/** Footsteps are heard from guards within this many tiles of a thief (3.10). */
export const FOOTSTEP_RANGE = 8;

/** Night clock for a full-size museum, in turns (3.2). Scaled by map size: see FULL_SIZE. */
export const NIGHT_CLOCK = 30;
/** Police countdown for a full-size museum, in turns (3.6). Scaled by map size like the night clock. */
export const POLICE_COUNTDOWN = 10;
/**
 * Width plus height of a full-size museum (40 by 28, 3.1). The night clock
 * and police countdown scale with a map's width plus height against this.
 * Chosen.
 */
export const FULL_SIZE = 68;

/** A thief sees all round, this many tiles (Chebyshev), blocked by walls and closed doors (3.10). Chosen. */
export const THIEF_SIGHT = 8;
/** Peeking through a door (3.10). */
export const PEEK_AP = 1;
/** Closing an open door next to the thief (3.1). */
export const CLOSE_DOOR_AP = 1;
/** Handing the target to an adjacent thief (3.8). */
export const HAND_AP = 1;

/**
 * Score (3.9): loot value by weight, minus perTurn for each turn taken, plus
 * ghost if the alarm never started, minus arrested for each thief arrested.
 * Chosen.
 */
export const SCORE = {
  loot: { light: 1000, heavy: 1400 },
  perTurn: 20,
  ghost: 500,
  arrested: 300,
  /** A win by the getaway chase scores less (3.6), so cutting it close never pays. Chosen: as much as an arrest. */
  getaway: 300,
} as const;

/**
 * The getaway chase (3.6): a thief this many steps or fewer from a van tile
 * when the police arrive runs for it, vaulting hedges on the way; anyone
 * farther is arrested. Chosen: one more than the longest move (the
 * Acrobat's 5), so a thief on the grounds by the van runs and one still at
 * the museum's door does not.
 */
export const GETAWAY_RANGE = 6;

/**
 * The winnability check (canWin, #11) gives up after this many search states
 * and lets the crew start, so it never blocks a crew it could not finish
 * judging. Chosen.
 */
export const CAN_WIN_SEARCH_LIMIT = 400;

/** Mini-games (3.11): fumbles a wired fixture forgives in one attempt; the next one trips the alarm. The same on every difficulty. */
export const FUMBLES_FORGIVEN = 2;
/**
 * Mini-game level (3.11): 1 easy, 2 normal, 3 hard. What a level means in
 * pixels and milliseconds lives with each game in src/ui/minigames/. Every
 * museum plays at normal until difficulty presets arrive (#75).
 */
export const MINIGAME_LEVEL = 2;
/**
 * Taking a heavy target (3.11): levels easier for a thief who carries heavy
 * loot at full speed, and harder for anyone else, so the Muscle gets wide
 * marks and others narrow ones. A light target plays at the museum's level.
 */
export const HEAVY_LIFT_LEVELS = 1;
/** The target's display case, and so taking it and swapping it, is wired on normal and hard (3.11). */
export const TARGET_WIRED = true;

/** Museum fairness (6.1, 6.2): no guard ever watches a tile this close to a van tile, so the crew can always step out of the van. Chosen (#224). */
export const VAN_CLEAR = 3;
/** Museum fairness (6.1, 6.2): the most turns, as a share, any guard may watch the doorway of a door to the outside. The tiles just inside are never watched. Inner doors have no limit. Chosen (#224). */
export const ENTRY_WATCH_SHARE = 0.5;
