// The six thieves as people: name, tagline, the one thing to watch out for,
// how they look, and the icon for each action on their info card. Approved
// by Andy on 18 December (issue #25). Body colours live in src/look/palette.ts,
// so the board views and the portraits share them; the face and outfit
// drawings are in portrait.ts.
//
// Rules stay in src/sim: an action's name, cost, loudness and why it is not
// possible come from the simulation (actionChoices). The only actions written
// here are skills the simulation has not built yet, so the crew sheet can show
// every thief; tools/coverage.test.ts fails once one of them is registered, so
// its entry here is deleted then.

import { tuning, type ThiefKind } from '../sim/index.ts';
import type { IconName } from './icons.ts';

const { ACTION_AP } = tuning;

/** The card icon for each action the simulation registers, by action kind. */
export const ACTION_ICONS: Readonly<Record<string, IconName>> = {
  move: 'move',
  peek: 'peek',
  close: 'close',
  knock: 'knock',
  smash: 'smash',
  take: 'take',
  hand: 'hand',
  subdue: 'subdue',
  force: 'force',
  drag: 'drag',
  pick: 'pick',
  crack: 'open',
  swap: 'swap',
};

/** The icon for an action with no entry above, so a new action still shows. */
export const FALLBACK_ICON: IconName = 'action';

/** A skill the simulation has not built yet, or an ability that is always on. */
export interface PlannedSkill {
  icon: IconName;
  label: string;
  /** What it does, one sentence for the detail strip. */
  note: string;
  /** The action kind it will be registered as, or null for an ability that is always on. */
  kind: string | null;
  cost: number;
  /** Paid every turn to keep the effect going, marked "/T". */
  perTurn?: boolean;
}

/** Proportions of the full figure, in portrait units (see portrait.ts). */
export interface Build {
  legLen: number;
  legW: number;
  torsoH: number;
  /** Shoulder and hip width. */
  W: number;
  w: number;
  armW: number;
  headR: number;
}

export interface Character {
  /** The role, as the crew-pick screen and the card's chip name it. */
  role: string;
  name: string;
  tagline: string;
  /** The card's one "watch out" line. */
  watch: string;
  skin: string;
  hair: string;
  trousers: string;
  shoes: string;
  build: Build;
  /** Skills not in the simulation yet and always-on abilities, after the registered ones in the card's first row. */
  planned: PlannedSkill[];
}

export const CREW: Record<ThiefKind, Character> = {
  muscle: {
    role: 'Muscle',
    name: 'Hollis Brack',
    tagline: 'Solves problems. Creates new ones.',
    watch: 'Slowest on the crew. His fixes are loud.',
    skin: '#eab89a',
    hair: '#b5562a',
    trousers: '#33384a',
    shoes: '#1a1c24',
    build: { legLen: 34, legW: 12, torsoH: 42, W: 56, w: 42, armW: 13, headR: 13 },
    planned: [],
  },
  safecracker: {
    role: 'Safecracker',
    name: 'Augustin Pell',
    tagline: 'Patient. Visible while being patient.',
    watch: 'No answer to anything electronic.',
    skin: '#f1caa5',
    hair: '#9a9aa2',
    trousers: '#2d2a38',
    shoes: '#3a2a22',
    build: { legLen: 40, legW: 9, torsoH: 36, W: 38, w: 32, armW: 9, headR: 12.5 },
    planned: [],
  },
  forger: {
    role: 'Forger',
    name: 'Odile Vance',
    tagline: 'Leaves the wall as she found it. Nearly.',
    watch: 'One fake per heist.',
    skin: '#e8b98f',
    hair: '#5a2e1e',
    trousers: '#2c3140',
    shoes: '#6b2430',
    build: { legLen: 40, legW: 8.5, torsoH: 36, W: 34, w: 36, armW: 8, headR: 12.5 },
    planned: [],
  },
  hacker: {
    role: 'Hacker',
    name: 'June Okafor',
    tagline: 'Works from a chair. Must stay in it.',
    watch: 'Effects end the moment she leaves the terminal.',
    skin: '#8d5a3b',
    hair: '#1a120d',
    trousers: '#262b36',
    shoes: '#e9e4d8',
    build: { legLen: 38, legW: 9.5, torsoH: 38, W: 40, w: 38, armW: 10, headR: 12.5 },
    planned: [
      { icon: 'loop', label: 'Loop cam', kind: 'loop', cost: ACTION_AP, perTurn: true, note: 'Loop one camera wired to this terminal.' },
      {
        icon: 'terminal',
        label: 'Door/laser',
        kind: 'terminal',
        cost: ACTION_AP,
        perTurn: true,
        note: 'Open or lock an electronic door, or switch off a laser line, wired to this terminal.',
      },
      {
        icon: 'radar',
        label: 'Guards',
        kind: 'radar',
        cost: ACTION_AP,
        perTurn: true,
        note: 'Show every guard on the map.',
      },
    ],
  },
  acrobat: {
    role: 'Acrobat',
    name: 'Priya Lark',
    tagline: 'Never uses a door if a ceiling will do.',
    watch: 'Cannot carry heavy loot at all.',
    skin: '#d9a27a',
    hair: '#1f1a16',
    trousers: '#1f8f82',
    shoes: '#e9e4d8',
    build: { legLen: 46, legW: 7.5, torsoH: 34, W: 32, w: 24, armW: 7, headR: 12 },
    planned: [
      { icon: 'lasers', label: 'Lasers', kind: null, cost: 0, note: 'Walk through laser lines.' },
      { icon: 'vent', label: 'Vents', kind: null, cost: 0, note: 'Travel through vents.' },
      { icon: 'climb', label: 'Climb', kind: 'climb', cost: ACTION_AP, note: 'Climb to the skylight at a marked climb point.' },
    ],
  },
  grifter: {
    role: 'Grifter',
    name: 'Desmond Quayle',
    tagline: 'Looks like he works here. He does not.',
    watch: 'Disguise ends for good if seen with loot, or at the alarm.',
    skin: '#7a4a2e',
    hair: '#14100d',
    trousers: '#2b2f3c',
    shoes: '#1a1c24',
    build: { legLen: 40, legW: 9, torsoH: 38, W: 40, w: 34, armW: 9, headR: 12.5 },
    planned: [
      { icon: 'disguise', label: 'Disguise', kind: null, cost: 0, note: 'Guards and cameras ignore you.' },
      {
        icon: 'chat',
        label: 'Chat',
        kind: 'chat',
        cost: ACTION_AP,
        note: 'An adjacent guard stays put and faces you through the next security phase.',
      },
    ],
  },
};

/** The six in crew-pick order. */
export const CREW_ORDER: ThiefKind[] = ['muscle', 'safecracker', 'forger', 'hacker', 'acrobat', 'grifter'];
