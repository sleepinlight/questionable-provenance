// The six thieves as people: name, tagline, the one thing to watch out for,
// how they look, and the actions their info card shows. Approved by Andy on
// 18 December (issue #25). Body colours live in src/ui/palette.ts, so the
// board views and the portraits share them; the face and outfit drawings are
// in portrait.ts.
//
// Rules stay in src/sim: costs and noise radii here are read from the tuning
// file, and the card asks the simulation whether an action is possible.

import { ACTION_AP, DRAG_MOVE, NOISE, PICK_AP, SWAP_AP } from '../sim/tuning.ts';
import type { ThiefKind } from '../sim/index.ts';
import type { IconName } from './icons.ts';

/** One tile on the info card. */
export interface CardAction {
  icon: IconName;
  label: string;
  /** What it does, one sentence for the detail strip. */
  note: string;
  /**
   * The simulation's action kind, which decides whether it is possible and
   * what it costs once registered. null for an ability that is always on.
   */
  sim: string | null;
  /** AP for an action the simulation has not registered yet, from the tuning file. */
  cost: number;
  /** Paid every turn to keep the effect going, marked "/T". */
  perTurn?: boolean;
  /** Noise radius in tiles, for loud actions. */
  noise?: number;
  /** Why it is not possible when the simulation has nothing here to do it to. */
  needs?: string;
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
  /** This thief's own skills, first row of the card. */
  skills: CardAction[];
}

/** What every thief can do (SPEC.md section 4), second row of the card. */
export const ANYONE: CardAction[] = [
  { icon: 'move', label: 'Move', sim: 'move', cost: ACTION_AP, note: 'Walk up to your move range. Routes avoid watched tiles where they can.', needs: 'every tile in reach is taken.' },
  {
    icon: 'peek',
    label: 'Peek',
    sim: 'peek',
    cost: ACTION_AP,
    note: 'Look through a closed door without opening it. Never exposes you.',
    needs: 'stand next to a closed door.',
  },
  {
    icon: 'knock',
    label: 'Knock',
    sim: 'knock',
    cost: ACTION_AP,
    noise: NOISE.knock,
    note: `Make a noise here. Guards within ${NOISE.knock} tiles come to look.`,
  },
  {
    icon: 'smash',
    label: 'Smash',
    sim: 'smash',
    cost: ACTION_AP,
    noise: NOISE.smash,
    note: 'Break a display case open. Leaves evidence.',
    needs: 'stand next to a closed display case.',
  },
];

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
    skills: [
      {
        icon: 'subdue',
        label: 'Subdue',
        sim: 'subdue',
        cost: ACTION_AP,
        note: 'Put an adjacent guard down for the night. Only works if they cannot see you.',
        needs: 'no guard next to you.',
      },
      {
        icon: 'force',
        label: 'Force door',
        sim: 'force',
        cost: ACTION_AP,
        noise: NOISE.force,
        note: 'Break a locked mechanical door open. Leaves evidence.',
        needs: 'stand next to a locked door.',
      },
      {
        icon: 'drag',
        label: 'Drag',
        sim: 'drag',
        cost: ACTION_AP,
        note: `Move a subdued guard out of sight, at move ${DRAG_MOVE}.`,
        needs: 'nobody to drag yet.',
      },
    ],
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
    skills: [
      {
        icon: 'pick',
        label: 'Pick lock',
        sim: 'pick',
        cost: PICK_AP,
        note: 'Open a locked mechanical door silently. You stay at the door while you work.',
        needs: 'stand next to a locked door.',
      },
      {
        icon: 'open',
        label: 'Open case',
        sim: 'crack',
        cost: ACTION_AP,
        note: 'Open a display case silently.',
        needs: 'stand next to a closed display case.',
      },
    ],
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
    skills: [
      {
        icon: 'swap',
        label: 'Swap fake',
        sim: 'swap',
        cost: SWAP_AP,
        note: 'Hang the fake in place of the target, so the frame is not evidence. One fake per heist.',
        needs: 'stand at the target.',
      },
    ],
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
    skills: [
      { icon: 'loop', label: 'Loop cam', sim: 'loop', cost: ACTION_AP, perTurn: true, note: 'Loop one camera wired to this terminal.', needs: 'stand at a terminal.' },
      {
        icon: 'terminal',
        label: 'Door/laser',
        sim: 'terminal',
        cost: ACTION_AP,
        perTurn: true,
        note: 'Open or lock an electronic door, or switch off a laser line, wired to this terminal.',
        needs: 'stand at a terminal.',
      },
      {
        icon: 'radar',
        label: 'Guards',
        sim: 'radar',
        cost: ACTION_AP,
        perTurn: true,
        note: 'Show every guard on the map.',
        needs: 'only at the security room terminal.',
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
    skills: [
      { icon: 'lasers', label: 'Lasers', sim: null, cost: 0, note: 'Walk through laser lines.' },
      { icon: 'vent', label: 'Vents', sim: null, cost: 0, note: 'Travel through vents.' },
      { icon: 'climb', label: 'Climb', sim: 'climb', cost: ACTION_AP, note: 'Climb to the skylight at a marked climb point.', needs: 'no climb point here.' },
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
    skills: [
      { icon: 'disguise', label: 'Disguise', sim: null, cost: 0, note: 'Guards and cameras ignore you.' },
      {
        icon: 'chat',
        label: 'Chat',
        sim: 'chat',
        cost: ACTION_AP,
        note: 'An adjacent guard stays put and faces you through the next security phase.',
        needs: 'no guard next to you.',
      },
    ],
  },
};

/** The six in crew-pick order. */
export const CREW_ORDER: ThiefKind[] = ['muscle', 'safecracker', 'forger', 'hacker', 'acrobat', 'grifter'];
