// Whether mini-games play, and how (SPEC.md 3.11).
//
// Feature flags, so mini-games can be turned on or off on the live game with
// no code change or deploy. One master switch for all of them, and one switch
// per game, keyed by the challenge's game name:
//
//   ?minigames=on         all mini-games on (each game still has its own switch)
//   ?minigames=off        all mini-games off
//   ?minigame-pins=off    just this game off; =on turns it back on
//
// Every game name gets its switch with no edit here. A switch given in the
// address is saved in this browser and lasts until it is given again, so it
// can go on any page. With nothing saved, the master switch is MINIGAMES
// below, and a game's switch is its entry in GAME_DEFAULTS, else on if the
// game is marked ready (game.ts) and off if not. The game
// has no backend, so a switch flips the game in the browser it is given in.
//
// With the master switch off the title screen offers no setting and the heist
// screen never opens a mini-game: every action is sent clean, and the game
// plays as it did before mini-games. A game switched off counts as clean too.
//
// With it on, the player's setting is On (the default), Relaxed (no timer,
// wider windows) or Off (every attempt is clean).

import type { Store } from '../store.ts';
import { GAMES } from './games.ts';

/** The master switch's default: mini-games ship turned off until they are ready. */
const MINIGAMES = false;

/** Games whose own switch starts off. The getaway chase changes how the police ending works, so it is off until switched on. */
const GAME_DEFAULTS: Record<string, boolean> = { run: false };

export const SETTINGS = ['on', 'relaxed', 'off'] as const;
export type MinigameSetting = (typeof SETTINGS)[number];

export interface MinigameFlags {
  /** The master switch. */
  all: boolean;
  /** Each game's own switch, where one was given; the rest take GAME_DEFAULTS, else whether the game is ready. */
  games: Record<string, boolean>;
}

const FLAG_KEY = 'questionable-provenance.minigames-flags.v1';
const SETTING_KEY = 'questionable-provenance.minigames.v1';

/** The address word for a game's switch, or for the master switch with no game: the one spelling the address and the switches screen share. */
export function flagParam(game?: string): string {
  return game === undefined ? 'minigames' : `minigame-${game}`;
}

/** The feature flags in this browser: the address's switches over the saved ones over the defaults. Saves what the address gave. */
export function minigameFlags(params: URLSearchParams, store: Store): MinigameFlags {
  let saved: Partial<MinigameFlags> = {};
  try {
    saved = JSON.parse(store.getItem(FLAG_KEY) ?? '{}') as Partial<MinigameFlags>;
  } catch {
    // Unreadable or blocked storage: the defaults.
  }
  const games = saved.games && typeof saved.games === 'object' ? saved.games : {};
  const flags: MinigameFlags = { all: typeof saved.all === 'boolean' ? saved.all : MINIGAMES, games: { ...games } };
  const all = params.get(flagParam());
  if (all === 'on' || all === 'off') flags.all = all === 'on';
  for (const [key, value] of params) {
    if (!key.startsWith(flagParam('')) || (value !== 'on' && value !== 'off')) continue;
    flags.games[key.slice(flagParam('').length)] = value === 'on';
  }
  try {
    if (all !== null || [...params.keys()].some((k) => k.startsWith(flagParam('')))) store.setItem(FLAG_KEY, JSON.stringify(flags));
  } catch {
    // Storage can be full or blocked; the switches then last only this page.
  }
  return flags;
}

/** The game's own switch, whatever the master switch says: the one given, else its entry in GAME_DEFAULTS, else whether the game is ready. */
export function gameSwitch(flags: MinigameFlags, game: string): boolean {
  return flags.games[game] ?? GAME_DEFAULTS[game] ?? GAMES[game]?.ready === true;
}

/** Whether this game plays: the master switch and its own switch are both on. */
export function flagOn(flags: MinigameFlags, game: string): boolean {
  return flags.all && gameSwitch(flags, game);
}

/** The player's setting, On when nothing is saved or storage fails. */
export function minigameSetting(store: Store): MinigameSetting {
  try {
    const saved = store.getItem(SETTING_KEY);
    return SETTINGS.find((s) => s === saved) ?? 'on';
  } catch {
    return 'on';
  }
}

export function saveMinigameSetting(store: Store, setting: MinigameSetting): void {
  try {
    store.setItem(SETTING_KEY, setting);
  } catch {
    // Storage can be full or blocked; the setting then lasts only this page.
  }
}
