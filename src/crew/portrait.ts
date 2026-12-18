// Crew portraits (issue #25): detailed, outlined figures drawn in code as SVG,
// ported from Andy's approved "Crew avatar styles" mockup. One function draws
// any thief in three views: the full figure (crew pick), the bust (info card)
// and the mini (crew bar, the full figure at small size).
//
// Per-character data (skin, hair, build) is in roster.ts and body colours in
// src/look/palette.ts; this file holds only the drawing. Faces and outfits are
// per thief below, so one thief can be redrawn without touching the others.

import type { ThiefKind } from '../sim/index.ts';
import { thiefColour } from '../look/index.ts';
import { CREW, type Build } from './roster.ts';

export type PortraitView = 'full' | 'bust' | 'mini';

/** The outline colour: a deep navy ink. */
const OUT = '#0d1526';
/** The caper mask and pupils. */
const MASK = '#15161c';
/** Whites of the eyes and teeth. */
const WHITE = '#f4efe4';
const STEEL = '#c9ccd2';



function mix(hex: string, to: string, t: number): string {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
const dark = (h: string, t = 0.25) => mix(h, '#000000', t);
const light = (h: string, t = 0.2) => mix(h, '#ffffff', t);

/** A rounded limb: an ink stroke under a coloured stroke. */
const limb = (d: string, w: number, c: string) =>
  `<path d="${d}" stroke="${OUT}" stroke-width="${w + 2.6}" stroke-linecap="round" fill="none"/>` +
  `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
const shape = (d: string, c: string) => `<path d="${d}" fill="${c}" stroke="${OUT}" stroke-width="1.3" stroke-linejoin="round"/>`;
const line = (d: string, c: string, w = 1.2) =>
  `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
const dot = (x: number, y: number, r: number, c: string, stroke = false) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"${stroke ? ` stroke="${OUT}" stroke-width="1.2"` : ''}/>`;
const rect = (x: number, y: number, w: number, h: number, c: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${extra}/>`;

/** Everything a face or outfit needs to place itself. */
interface Geo extends Build {
  cx: number;
  top: number;
  hipY: number;
  /** Eye line, the centre of the head. */
  hy: number;
  rx: number;
  ry: number;
  /** Chin depth below the eye line. */
  ryB: number;
  colour: string;
  skin: string;
  hair: string;
}

/** Layers an outfit adds, in drawing order. */
interface Outfit {
  back?: string;
  torso?: string;
  torsoDetail?: string;
  chest?: string;
  sleeve?: string;
  hands?: string;
  underHands?: string;
  front?: string;
  backHair?: string;
  hair?: string;
  top?: string;
}

interface Eyes {
  rx: number;
  ry: number;
  tilt?: number;
  /** Heavy lids: the share of the eye covered. */
  lid?: number;
  lash?: boolean;
  iris?: string;
}

/**
 * A face. w is the head's width and bottom its chin depth, both times head
 * size; k squares the jaw and cw widens the chin.
 */
interface Face {
  w: number;
  top: number;
  bottom: number;
  k: number;
  cw: number;
  eyes: Eyes;
  skin?: (g: Geo) => string;
  nose: (g: Geo) => string;
  mouth: (g: Geo) => string;
  extra?: (g: Geo) => string;
}

const OUTFIT: Record<ThiefKind, (g: Geo) => Outfit> = {
  // Big frame, tee with a crew neck and belt, rolled beanie, duffel bag.
  muscle: (g) => {
    const { cx, top, hipY, hy, rx, ry } = g;
    const W = g.W / 2;
    return {
      torsoDetail:
        line(`M${cx - 7} ${top} q7 7 14 0`, dark(g.colour, 0.35), 1.4) + rect(cx - 30, hipY - 6, 60, 6, '#2b2420') + rect(cx - 3, hipY - 6, 6, 6, '#c9a24a'),
      top:
        shape(`M${cx - rx - 1.5} ${hy - 3} Q${cx - rx} ${hy - ry - 6} ${cx} ${hy - ry - 6} Q${cx + rx} ${hy - ry - 6} ${cx + rx + 1.5} ${hy - 3} Z`, '#3a3f4c') +
        shape(`M${cx - rx - 2} ${hy - 6.5} L${cx + rx + 2} ${hy - 6.5} L${cx + rx + 2} ${hy - 2.5} L${cx - rx - 2} ${hy - 2.5} Z`, '#4a5060') +
        line(`M${cx - 4} ${hy - ry - 4} l0 6 M${cx + 2} ${hy - ry - 4} l0 6`, '#2a2e38', 1),
      underHands:
        line(`M${cx + W - 4} ${hipY + 12} L${cx + W + 2} ${hipY + 3} L${cx + W + 8} ${hipY + 12}`, OUT, 2.2) +
        shape(`M${cx + W - 10} ${hipY + 11} h20 a6 6 0 0 1 6 6 v5 a4 4 0 0 1 -4 4 h-24 a4 4 0 0 1 -4 -4 v-5 a6 6 0 0 1 6 -6 z`, '#4b5568') +
        line(`M${cx + W - 13} ${hipY + 17} h30`, '#2d3444', 1.4) +
        dot(cx + W + 12, hipY + 17, 1.4, '#c9a24a'),
    };
  },
  // Turtleneck, tool belt, gloves, flat cap, stethoscope.
  safecracker: (g) => {
    const { cx, top, hipY, hy, rx, ry } = g;
    return {
      hands: '#3a3446',
      chest: shape(`M${cx - 8} ${top - 1} h16 v5 q-8 3 -16 0 z`, dark(g.colour, 0.2)),
      torsoDetail: rect(cx - 25, hipY - 8, 50, 7, '#5a4030') + [-10, -4, 2, 8].map((d) => rect(cx + d, hipY - 11, 3, 8, STEEL)).join(''),
      front: line(`M${cx - 6} ${top + 3} q-3 14 6 15 q9 -1 6 -15`, STEEL, 1.6) + line(`M${cx} ${top + 18} v6`, STEEL, 1.6) + dot(cx, top + 26, 3.4, '#dfe2e7', true),
      backHair: shape(`M${cx - rx - 1} ${hy + 4} q-1 -6 2 -8 l${rx * 2 - 2} 0 q3 2 2 8 z`, g.hair),
      top:
        shape(`M${cx - rx - 2} ${hy - 4} Q${cx - rx} ${hy - ry - 3} ${cx + 1} ${hy - ry - 3} Q${cx + rx + 2} ${hy - ry - 2} ${cx + rx + 2} ${hy - 5} Z`, '#4a4458') +
        shape(`M${cx - rx} ${hy - 5} L${cx + rx + 9} ${hy - 5} q-2 3 -8 3 L${cx - rx} ${hy - 3} Z`, '#3a3446') +
        dot(cx + 1, hy - ry - 3, 1.4, '#3a3446'),
    };
  },
  // Painter's smock with buttons and paint, red scarf, bob, beret, poster tube.
  forger: (g) => {
    const { cx, top, hipY, hy, rx, ry } = g;
    return {
      back:
        `<g transform="rotate(24 ${cx + 10} ${top + 12})">` +
        shape(`M${cx + 6} ${top - 22} h9 v52 h-9 z`, '#d8cdb6') +
        shape(`M${cx + 5} ${top - 24} h11 v6 h-11 z`, '#8c1d2a') +
        '</g>',
      torsoDetail:
        [8, 18, 28].map((d) => dot(cx, top + d, 1.4, dark(g.colour, 0.4))).join('') +
        dot(cx - 10, top + 24, 2.2, '#2f9c7a') +
        dot(cx - 13, top + 27, 1.4, '#d9452b') +
        dot(cx + 9, top + 30, 1.8, '#2a4fa8') +
        line(`M${cx} ${top + 2} V${hipY}`, dark(g.colour, 0.3), 1),
      chest:
        line(`M${cx - 15} ${top + 2} L${cx + 14} ${hipY - 6}`, '#7a5a1a', 2.2) +
        shape(`M${cx - 9} ${top - 1} q9 5 18 0 l1 4 q-10 6 -20 0 z`, '#c8382c') +
        shape(`M${cx + 4} ${top + 2} l3 12 l-5 0 z`, '#a82c22'),
      backHair: shape(`M${cx - rx - 2} ${hy + 8} Q${cx - rx - 3} ${hy - ry} ${cx} ${hy - ry - 1} Q${cx + rx + 3} ${hy - ry} ${cx + rx + 2} ${hy + 8} Z`, g.hair),
      hair: shape(`M${cx - rx - 1} ${hy - 4} q${rx} -5 ${rx * 2 + 2} 0 l0 -3 q${-rx} -6 ${-rx * 2 - 2} 0 z`, g.hair),
      top:
        `<g transform="rotate(-12 ${cx} ${hy - ry})">` +
        shape(`M${cx - rx - 5} ${hy - ry + 4} Q${cx - 2} ${hy - ry - 9} ${cx + rx + 5} ${hy - ry + 3} Q${cx} ${hy - ry + 8} ${cx - rx - 5} ${hy - ry + 4} Z`, '#6b2430') +
        line(`M${cx} ${hy - ry - 4} l1 -4`, '#6b2430', 2) +
        '</g>',
    };
  },
  // Hoodie with drawstrings and pocket, headphones round the neck, laptop.
  hacker: (g) => {
    const { cx, top, hipY, hy, rx, ry } = g;
    const curl = '#3a2418';
    return {
      backHair: shape(
        `M${cx - rx - 5} ${hy + ry} Q${cx - rx - 7} ${hy - ry - 6} ${cx} ${hy - ry - 6} Q${cx + rx + 7} ${hy - ry - 6} ${cx + rx + 5} ${hy + ry} Z`,
        dark(g.colour, 0.1),
      ),
      hair:
        [-6, -2, 2, 6].map((d) => dot(cx + d, hy - 9, 2.4, curl)).join('') +
        [
          [2, 0],
          [5, 0.8],
          [8, 0.2],
          [11, 1],
        ]
          .map(([d, o]) => dot(cx - rx + o!, hy + d!, 2.1, curl) + dot(cx + rx - o!, hy + d!, 2.1, curl))
          .join('') +
        line(`M${cx - rx - 3} ${hy - 6} Q${cx} ${hy - ry - 4} ${cx + rx + 3} ${hy - 6}`, light(g.colour, 0.15), 2.5),
      torsoDetail: shape(`M${cx - 12} ${hipY - 14} h24 l3 12 h-30 z`, dark(g.colour, 0.12)),
      chest:
        line(`M${cx - 4} ${top + 2} v10 M${cx + 4} ${top + 2} v8`, '#e9e4d8', 1.2) +
        line(`M${cx - 11} ${top + 3} Q${cx} ${top + 12} ${cx + 11} ${top + 3}`, '#20242e', 2.6) +
        dot(cx - 11, top + 4, 3.2, '#20242e', true) +
        dot(cx + 11, top + 4, 3.2, '#20242e', true),
      underHands:
        shape(`M${cx - 20} ${hipY - 18} h40 l-3 -20 h-34 z`, '#2d3444') +
        rect(cx - 14, hipY - 35, 28, 14, '#13324f') +
        line(`M${cx - 11} ${hipY - 31} h10 M${cx - 11} ${hipY - 28} h16 M${cx - 11} ${hipY - 25} h7`, '#7fd1ff', 1.3) +
        shape(`M${cx - 22} ${hipY - 18} h44 v3 h-44 z`, '#4b5568'),
    };
  },
  // Slim build, side stripe, headband, ponytail, rope coil with a carabiner.
  acrobat: (g) => {
    const { cx, top, hipY, hy, rx, ry } = g;
    const W = g.W / 2;
    return {
      sleeve: g.colour,
      torsoDetail: rect(cx + 7, top, 3, g.torsoH, '#e9e4d8', ' opacity="0.8"'),
      backHair:
        shape(`M${cx - rx + 1} ${hy - 6} q-12 4 -10 20 q6 -4 7 -14 z`, g.hair) +
        shape(`M${cx - rx} ${hy + 4} Q${cx - rx - 1} ${hy - ry - 1} ${cx} ${hy - ry - 1} Q${cx + rx + 1} ${hy - ry - 1} ${cx + rx} ${hy + 2} Z`, g.hair),
      hair: shape(`M${cx - rx - 1} ${hy - 9} Q${cx} ${hy - 12} ${cx + rx + 1} ${hy - 9} l0 4 Q${cx} ${hy - 8} ${cx - rx - 1} ${hy - 5} z`, '#e9e4d8'),
      front:
        `<g transform="rotate(-35 ${cx} ${top + 14})">` +
        [16, 12.5]
          .map(
            (r, i) =>
              `<ellipse cx="${cx + 2}" cy="${top + 14}" rx="${r * 0.62}" ry="${r}" stroke="${OUT}" stroke-width="5" fill="none"/>` +
              `<ellipse cx="${cx + 2}" cy="${top + 14}" rx="${r * 0.62}" ry="${r}" stroke="${i ? '#bfa66b' : '#d8c28a'}" stroke-width="2.6" fill="none"/>`,
          )
          .join('') +
        '</g>' +
        line(`M${cx + W - 3} ${hipY - 6} a3 4.5 0 1 1 6 0`, STEEL, 1.8),
    };
  },
  // Blazer with lapels, shirt and tie, lanyard badge, side parting, clipboard.
  grifter: (g) => {
    const { cx, top, hipY, hy, rx, ry } = g;
    const W = g.W / 2;
    return {
      torsoDetail:
        shape(`M${cx - 8} ${top} L${cx} ${top + 20} L${cx + 8} ${top} Z`, '#f3efe6') +
        shape(`M${cx - 2} ${top + 2} h4 l1 14 l-3 4 l-3 -4 z`, '#2a3b5c') +
        shape(`M${cx - 8} ${top} L${cx} ${top + 22} L${cx - 12} ${top + 10} Z`, dark(g.colour, 0.12)) +
        shape(`M${cx + 8} ${top} L${cx} ${top + 22} L${cx + 12} ${top + 10} Z`, dark(g.colour, 0.2)) +
        dot(cx - 3, hipY - 8, 1.3, dark(g.colour, 0.45)) +
        line(`M${cx - 16} ${top + 26} h8`, dark(g.colour, 0.35), 1.2),
      chest:
        line(`M${cx - 9} ${top + 1} L${cx + 6} ${top + 20} L${cx + 11} ${top + 1}`, '#1d2230', 1.1) +
        shape(`M${cx + 2} ${top + 20} h9 v12 h-9 z`, '#e9e4d8') +
        rect(cx + 4, top + 23, 5, 4, '#5b6b8a') +
        line(`M${cx + 4} ${top + 29.5} h5`, '#8a8f99', 1),
      hair:
        shape(
          `M${cx - rx - 0.3} ${hy - 2} Q${cx - rx - 0.8} ${hy - ry - 1.5} ${cx} ${hy - ry - 1.5} Q${cx + rx + 0.8} ${hy - ry - 1.5} ${cx + rx + 0.3} ${hy - 2} Q${cx} ${hy - 9} ${cx - rx - 0.3} ${hy - 2} Z`,
          g.hair,
        ) +
        [
          [-8, -8],
          [-5, -10.5],
          [6, -9.5],
          [8.5, -7],
          [-1, -11.5],
          [3, -11],
        ]
          .map(([x, y]) => line(`M${cx + x!} ${hy + y!} l1.2 -0.6`, '#a9a9b0', 0.9))
          .join(''),
      underHands:
        shape(`M${cx - W - 16} ${hipY - 8} h15 v22 h-15 z`, '#b08a5a') +
        rect(cx - W - 14, hipY - 5, 11, 17, '#f3efe6') +
        line(`M${cx - W - 12} ${hipY} h7 M${cx - W - 12} ${hipY + 3} h7 M${cx - W - 12} ${hipY + 6} h5`, '#8a8f99', 0.9) +
        shape(`M${cx - W - 11} ${hipY - 10} h7 v4 h-7 z`, '#8a8f99'),
    };
  },
};

// Three women (Forger, Hacker, Acrobat) and three men (Muscle, Safecracker, Grifter).
const FACES: Record<ThiefKind, Face> = {
  // A big, pale, ginger-bearded man with a nose that has been broken.
  muscle: {
    w: 1,
    top: 1,
    bottom: 1.08,
    k: 0.82,
    cw: 0.68,
    eyes: { rx: 2.2, ry: 1.6, lid: 0.35 },
    skin: (g) =>
      `<path d="M${g.cx - g.rx} ${g.hy + 1} L${g.cx - g.rx + 1.5} ${g.hy + 6.5} Q${g.cx} ${g.hy + 4.5} ${g.cx + g.rx - 1.5} ${g.hy + 6.5} L${g.cx + g.rx} ${g.hy + 1} V${g.hy + 22} H${g.cx - g.rx} Z" fill="${g.hair}"/>` +
      line(`M${g.cx - g.rx + 3} ${g.hy + 6} Q${g.cx} ${g.hy + 4} ${g.cx + g.rx - 3} ${g.hy + 6}`, dark(g.hair, 0.25), 0.9),
    nose: (g) =>
      shape(`M${g.cx - g.rx + 1.5} ${g.hy + g.ryB - 3} Q${g.cx} ${g.hy + g.ryB + 7} ${g.cx + g.rx - 1.5} ${g.hy + g.ryB - 3} Z`, g.hair) +
      line(`M${g.cx} ${g.hy + 0.5} l1.6 2.6 l-1.2 1 l2.2 2.6 l-3.2 0.6`, dark(g.skin, 0.4)),
    mouth: (g) => line(`M${g.cx - 3} ${g.hy + 10} q3 -0.8 6 0`, '#4a1f12', 1.4),
  },
  // A long-faced older man: grey moustache, heavy lids, lined cheeks.
  safecracker: {
    w: 0.82,
    top: 1,
    bottom: 1.2,
    k: 0.45,
    cw: 0.3,
    eyes: { rx: 2.6, ry: 2, lid: 0.55 },
    skin: (g) =>
      line(`M${g.cx - 7} ${g.hy + 3.5} q2 1.2 4 0 M${g.cx + 3} ${g.hy + 3.5} q2 1.2 4 0`, dark(g.skin, 0.25), 0.9) +
      line(`M${g.cx - 7} ${g.hy + 9} q1 2 0 4 M${g.cx + 7} ${g.hy + 9} q-1 2 0 4`, dark(g.skin, 0.2), 0.9),
    nose: (g) => line(`M${g.cx + 0.5} ${g.hy + 1} l2.5 6 l-3.5 1`, dark(g.skin, 0.35)),
    mouth: (g) => line(`M${g.cx - 3} ${g.hy + 11.5} h6`, '#5a2a22', 1.1),
    extra: (g) => shape(`M${g.cx - 6} ${g.hy + 9.5} q3 -3 6 -1 q3 -2 6 1 q-1 2.5 -6 1.2 q-5 1.3 -6 -1.2 z`, '#c4c4cc'),
  },
  // Green eyes, red lips, a beauty mark, a gold earring and a fringe.
  forger: {
    w: 0.9,
    top: 1,
    bottom: 0.98,
    k: 0.35,
    cw: 0.1,
    eyes: { rx: 3.1, ry: 2.8, tilt: -4, lash: true, iris: '#3a7d44' },
    nose: (g) => line(`M${g.cx + 0.5} ${g.hy + 4} q1.5 1.5 -0.5 2`, dark(g.skin, 0.35)),
    mouth: (g) => shape(`M${g.cx - 3} ${g.hy + 8.3} q1.5 -1.5 3 -0.4 q1.5 -1.1 3 0.4 q-3 3 -6 0 z`, '#c8382c'),
    skin: (g) => dot(g.cx + 5, g.hy + 7, 0.7, '#3a1f1a'),
    extra: (g) =>
      `<circle cx="${g.cx + g.rx + 0.5}" cy="${g.hy + 7}" r="2.4" fill="none" stroke="#d8a530" stroke-width="1.2"/>` +
      shape(`M${g.cx - g.rx - 1} ${g.hy - 3} q${g.rx} -3 ${g.rx * 2 + 2} 0 l0 -5 q${-g.rx - 1} -4 ${-g.rx * 2 - 2} 0 z`, g.hair),
  },
  // A young woman with curls, thin rectangular glasses and a nose stud.
  hacker: {
    w: 0.86,
    top: 1,
    bottom: 0.98,
    k: 0.3,
    cw: 0.12,
    eyes: { rx: 2.8, ry: 2.5, lash: true, iris: '#3a2218' },
    nose: (g) => line(`M${g.cx + 0.5} ${g.hy + 4} q1.8 1.5 -0.4 2.2`, dark(g.skin, 0.4)) + dot(g.cx + 2.3, g.hy + 5.6, 0.75, '#e9e4d8'),
    mouth: (g) => shape(`M${g.cx - 3} ${g.hy + 8.5} q3 2.8 6 0 q-3 0.9 -6 0 z`, '#6b2a2a'),
    extra: (g) =>
      [-1, 1]
        .map(
          (sd) =>
            `<rect x="${g.cx + sd * g.rx * 0.47 - 4.3}" y="${g.hy - 4.6}" width="8.6" height="6" rx="1.2" fill="none" stroke="#e9e4d8" stroke-width="1"/>`,
        )
        .join('') + line(`M${g.cx - 1} ${g.hy - 2.2} h2`, '#e9e4d8', 1),
  },
  // Freckles, a wide grin and tilted eyes.
  acrobat: {
    w: 0.86,
    top: 1,
    bottom: 1,
    k: 0.4,
    cw: 0.25,
    eyes: { rx: 2.9, ry: 2.5, tilt: -6, lash: true },
    skin: (g) =>
      [
        [-6, 4],
        [-4.5, 5.2],
        [-7.2, 5.6],
        [5, 4.2],
        [6.5, 5.4],
        [4, 5.6],
      ]
        .map(([x, y]) => dot(g.cx + x!, g.hy + y!, 0.55, dark(g.skin, 0.35)))
        .join(''),
    nose: (g) => dot(g.cx + 0.6, g.hy + 4.6, 1, dark(g.skin, 0.2)),
    mouth: (g) => shape(`M${g.cx - 4} ${g.hy + 7.5} q4 5 8 0 z`, WHITE),
  },
  // A round, friendly, trustworthy-looking man: warm grin, goatee, rosy cheeks.
  grifter: {
    w: 1,
    top: 1,
    bottom: 1,
    k: 0.6,
    cw: 0.55,
    eyes: { rx: 2.6, ry: 2, lid: 0.3 },
    skin: (g) =>
      dot(g.cx - 7, g.hy + 5.5, 2.6, 'rgba(220,90,90,0.28)') +
      dot(g.cx + 7, g.hy + 5.5, 2.6, 'rgba(220,90,90,0.28)') +
      line(`M${g.cx - 5} ${g.hy + g.ryB - 1} q5 2 10 0`, dark(g.skin, 0.3), 0.9),
    nose: (g) => line(`M${g.cx - 2.2} ${g.hy + 4.2} q2.2 2.4 4.4 0`, dark(g.skin, 0.45)),
    mouth: (g) =>
      shape(`M${g.cx - 5} ${g.hy + 7.4} Q${g.cx} ${g.hy + 8.8} ${g.cx + 5} ${g.hy + 7.4} Q${g.cx} ${g.hy + 13.2} ${g.cx - 5} ${g.hy + 7.4} Z`, WHITE) +
      shape(`M${g.cx - 2} ${g.hy + 11.6} q2 0.8 4 0 l-0.6 3 q-1.4 0.6 -2.8 0 z`, '#2a1d15'),
  },
};

/** An SVG portrait of this thief, as markup. Unknown kinds draw nothing. */
export function portrait(kind: ThiefKind, view: PortraitView = 'full'): string {
  const who = CREW[kind];
  const face = FACES[kind];
  const outfit = OUTFIT[kind];
  if (!who || !face || !outfit) return '';
  const L = who.build;
  // Ids are per thief and view, so redrawing gives the same markup.
  const id = `qp-${kind}-${view}`;
  const colour = thiefColour(kind);
  const cx = 60;
  const ground = 152;
  const hipY = ground - L.legLen;
  const top = hipY - L.torsoH;
  const ryB = L.headR * face.bottom;
  const hy = top - 4 - ryB;
  const rx = L.headR * face.w;
  const ry = L.headR * face.top;
  const g: Geo = { ...L, cx, top, hipY, hy, rx, ry, ryB, colour, skin: who.skin, hair: who.hair };
  const P = outfit(g);

  let s = `<ellipse cx="${cx}" cy="${ground + 2}" rx="${L.W / 2 + 12}" ry="4" fill="rgba(0,0,0,0.35)"/>`;
  s += P.back ?? '';
  // Legs and shoes.
  const lx = L.w / 4 + 1;
  s += limb(`M${cx - lx} ${hipY - 2} L${cx - lx - 1} ${ground - 5}`, L.legW, who.trousers);
  s += limb(`M${cx + lx} ${hipY - 2} L${cx + lx + 1} ${ground - 5}`, L.legW, dark(who.trousers, 0.15));
  for (const [x, d] of [
    [cx - lx - 2, -3],
    [cx + lx + 2, 3],
  ] as const) {
    s += shape(`M${x - L.legW / 2 - 1 + Math.min(d, 0)} ${ground} q0 -7 ${L.legW / 2 + 2} -7 q${L.legW / 2 + 3} 0 ${L.legW / 2 + 3 + Math.abs(d)} 7 z`, who.shoes);
  }
  // Torso with rounded shoulders, then the shaded side.
  const W = L.W / 2;
  const w = L.w / 2;
  const r = 8;
  const torso = `M${cx - W} ${top + r} Q${cx - W} ${top} ${cx - W + r} ${top} L${cx + W - r} ${top} Q${cx + W} ${top} ${cx + W} ${top + r} L${cx + w} ${hipY} Q${cx} ${hipY + 3} ${cx - w} ${hipY} Z`;
  s += `<clipPath id="${id}t"><path d="${torso}"/></clipPath>`;
  s += shape(torso, P.torso ?? colour);
  s +=
    `<g clip-path="url(#${id}t)">` +
    rect(cx + W * 0.35, top, W, L.torsoH + 4, 'rgba(0,0,0,0.18)') +
    rect(cx - W, top, W * 0.35, L.torsoH + 4, 'rgba(255,255,255,0.12)') +
    (P.torsoDetail ?? '') +
    '</g>';
  s += P.chest ?? '';
  // Arms, slightly away from the body, with hands.
  const sx = W - L.armW / 2 + 1;
  const hand = P.hands ?? who.skin;
  const sleeve = P.sleeve ?? colour;
  s += limb(`M${cx - sx} ${top + L.armW / 2 + 1} Q${cx - W - 5} ${top + L.torsoH * 0.55} ${cx - W - 2} ${hipY + 2}`, L.armW, sleeve);
  s += limb(`M${cx + sx} ${top + L.armW / 2 + 1} Q${cx + W + 5} ${top + L.torsoH * 0.55} ${cx + W + 2} ${hipY + 2}`, L.armW, dark(sleeve, 0.18));
  s += P.underHands ?? '';
  s += dot(cx - W - 2, hipY + 4, L.armW * 0.55 + 0.5, hand, true) + dot(cx + W + 2, hipY + 4, L.armW * 0.55 + 0.5, dark(hand, 0.12), true);
  s += P.front ?? '';
  // Neck, ears, head.
  s += shape(`M${cx - 4} ${top + 2} L${cx - 4} ${hy + ryB - 3} L${cx + 4} ${hy + ryB - 3} L${cx + 4} ${top + 2} Z`, dark(who.skin, 0.12));
  s += P.backHair ?? '';
  s += dot(cx - rx, hy + 2, 3, who.skin, true) + dot(cx + rx, hy + 2, 3, dark(who.skin, 0.12), true);
  const jaw = ryB * face.k;
  const cw = rx * face.cw;
  const chin = hy + ryB;
  const head = `M${cx - rx} ${hy} A${rx} ${ry} 0 0 1 ${cx + rx} ${hy} C${cx + rx} ${hy + jaw} ${cx + cw + 3} ${chin} ${cx} ${chin} C${cx - cw - 3} ${chin} ${cx - rx} ${hy + jaw} ${cx - rx} ${hy} Z`;
  s += `<clipPath id="${id}h"><path d="${head}"/></clipPath>`;
  s += shape(head, who.skin);
  s += `<g clip-path="url(#${id}h)">` + rect(cx + rx * 0.35, hy - ry, rx, ry + ryB + 2, 'rgba(0,0,0,0.14)') + (face.skin?.(g) ?? '') + '</g>';
  s += face.nose(g) + face.mouth(g);
  // The caper mask, with eyes behind it.
  s += shape(`M${cx - rx - 8} ${hy - 1} l5 -2 l0 4 z M${cx - rx - 7} ${hy + 3} l5 -3 l0 4 z`, MASK);
  s += shape(`M${cx - rx - 1.5} ${hy - 5} Q${cx} ${hy - 9} ${cx + rx + 1.5} ${hy - 5} L${cx + rx + 1.5} ${hy + 1.5} Q${cx} ${hy + 4} ${cx - rx - 1.5} ${hy + 1.5} Z`, MASK);
  const E = face.eyes;
  const es = rx * 0.47;
  for (const side of [-1, 1]) {
    const ex = cx + side * es;
    const ey = hy - 1.5;
    s +=
      `<g transform="rotate(${side * (E.tilt ?? 0)} ${ex} ${ey})">` +
      `<ellipse cx="${ex}" cy="${ey}" rx="${E.rx}" ry="${E.ry}" fill="${WHITE}"/>` +
      dot(ex + 0.8, ey + (E.lid ? 0.5 : 0.1), Math.min(1.3, E.ry * 0.6), E.iris ?? MASK) +
      (E.lid ? rect(ex - E.rx - 0.5, ey - E.ry - 0.5, E.rx * 2 + 1, E.ry * E.lid + 0.5, MASK) : '') +
      (E.lash ? line(`M${ex + side * E.rx * 0.9} ${ey - E.ry * 0.5} l${side * 1.8} -1.6`, MASK, 1) : '') +
      '</g>';
  }
  s += face.extra?.(g) ?? '';
  s += P.hair ?? '';
  s += P.top ?? '';
  const box = view === 'bust' ? `${cx - 46} ${hy - ry - 10} 92 80` : '4 32 112 128';
  return `<svg viewBox="${box}" role="img" aria-label="${who.name}, the ${who.role}">${s}</svg>`;
}
