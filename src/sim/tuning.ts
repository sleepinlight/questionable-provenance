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
} as const;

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
/** The target's display case, and so taking it and swapping it, is wired on normal and hard (3.11). */
export const TARGET_WIRED = true;

/**
 * Generated museum sizes (SPEC.md 6.2, #10): the building's outer walls in
 * tiles, without grounds and street; rooms, the fewest and most a building
 * keeps; guards at each difficulty, one of them walking the grounds. The map
 * adds GROUNDS on every side and two rows of street, so a game night museum
 * is about 40 by 28 tiles (3.1). Chosen: #13 tunes them.
 */
export const MUSEUM_SIZES = {
  quick: { building: { width: [17, 19], height: [13, 14] }, rooms: [5, 7], guards: { easy: 2, normal: 2, hard: 3 } },
  afternoon: { building: { width: [23, 25], height: [15, 16] }, rooms: [8, 11], guards: { easy: 2, normal: 3, hard: 4 } },
  'game night': { building: { width: [29, 31], height: [17, 18] }, rooms: [12, 16], guards: { easy: 3, normal: 4, hard: 6 } },
} as const;

/**
 * Generated museum difficulties (#10): offPlan, the most fixtures left off
 * the crew's floor plan (3.10, 6.2 step 7: three at normal, #10), room features included; clock,
 * the night clock as a share of the size-scaled clock (3.2). Guards are per
 * size in MUSEUM_SIZES. Chosen: #13 tunes them.
 */
export const DIFFICULTIES = {
  easy: { offPlan: 1, clock: 1.2 },
  normal: { offPlan: 3, clock: 1 },
  hard: { offPlan: 5, clock: 0.85 },
} as const;

/** The daily heist's size and difficulty: one for everyone (6.3). Chosen. */
export const DAILY = { size: 'afternoon', difficulty: 'normal' } as const;

/**
 * The viability check (SPEC.md 6.2 step 5): a museum is kept when between
 * min and max trios pass and every thief is in at least eachThief of them.
 * The fun report checks museums against the same range.
 */
export const VIABLE_TRIOS = { min: 6, max: 14, eachThief: 2 } as const;

/** Room features design (#10): features cover at most this share of a room's floor. */
export const FEATURE_SHARE = 0.15;
/** Room features design: a gallery or hall at least this many tiles each way gets exactly one centrepiece. */
export const CENTREPIECE_ROOM = 6;
/** Room features design: in a room this many tiles across, no straight line joins two of its doors. */
export const STRAIGHT_PATH_ROOM = 8;

/** Tiles of grounds between a generated building and the map edge or street, fewest and most (6.2 step 2). */
export const GROUNDS = [4, 6] as const;

/** Turns a generated laser line stays lit and dark, fewest and most of each (section 5). Chosen. */
export const LASER_CYCLE = [2, 3] as const;
