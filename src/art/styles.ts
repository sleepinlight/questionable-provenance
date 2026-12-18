// The drawing styles. Each one is a small set of composition rules, not a
// scatter of shapes: a dominant form, something that answers it, and one
// accent. Everything is drawn in Canvas 2D from a seeded generator.
//
// Palette colours arrive in order of prominence: colours[0] is the dominant
// form and colours[1] the next most visible, because titles and notes name
// them ("Vermilion over Cobalt" must show vermilion over cobalt).

import type { Palette, Swatch } from './palettes.ts';
import { int, pick, range, type Rng } from './rng.ts';

type Ctx = CanvasRenderingContext2D;

export type StyleId = 'hard-edge' | 'colour-field' | 'line-study' | 'figure' | 'tiles';

export interface Style {
  readonly kind: 'painting' | 'sculpture';
  /** Width over height. */
  readonly aspects: readonly number[];
  readonly media: readonly string[];
  readonly years: readonly [number, number];
  draw(g: Ctx, r: Rng, p: Palette, w: number, h: number): void;
}

const TAU = Math.PI * 2;

/** A fine speckle so flat colour reads as paint on a surface. */
function grain(g: Ctx, r: Rng, w: number, h: number, amount: number): void {
  g.save();
  const dot = Math.max(1, Math.min(w, h) / 220);
  const n = Math.round((w * h) / (dot * dot * 60));
  for (let i = 0; i < n; i++) {
    g.globalAlpha = amount * r();
    g.fillStyle = r() < 0.5 ? '#000' : '#fff';
    g.fillRect(r() * w, r() * h, dot, dot);
  }
  g.restore();
}

/** Rough perceived lightness of a #rrggbb colour, 0 to 1. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function fill(g: Ctx, colour: string, w: number, h: number): void {
  g.fillStyle = colour;
  g.fillRect(0, 0, w, h);
}

// Hard-edge: a form sits on a band (a horizon or a pillar) and a quarter
// disc in the opposite corner answers it. Everything snaps to a 12-unit grid.
const hardEdge: Style = {
  kind: 'painting',
  aspects: [1, 0.8, 1.25],
  media: ['Acrylic on canvas', 'Synthetic polymer on linen', 'Enamel on board'],
  years: [1958, 1981],
  draw(g, r, p, w, h) {
    const [a, b, c] = p.colours;
    const m = Math.min(w, h);
    const u = m / 12;
    const snap = (v: number) => Math.round(v / u) * u;
    fill(g, p.ground.hex, w, h);

    const left = r() < 0.5;
    const cx = snap(w * (left ? 1 / 3 : 2 / 3));
    const horizon = snap(h * range(r, 0.5, 0.62));
    const rad = snap(m * range(r, 0.18, 0.26));

    // What the form rests on: a band across the picture or a pillar under
    // it. Nothing floats (rule added after the issue #12 contact sheet).
    const band = r() < 0.65;
    g.fillStyle = b.hex;
    if (band) g.fillRect(0, horizon, w, snap((h - horizon) * range(r, 0.45, 0.75)));
    else g.fillRect(cx - rad * 0.7, horizon, rad * 1.4, h - horizon);

    // The counterweight: a quarter disc in the far corner.
    const cr = snap(m * range(r, 0.24, 0.36));
    const corner = left ? w : 0;
    const top = r() < 0.5;
    g.fillStyle = c.hex;
    g.beginPath();
    g.moveTo(corner, top ? 0 : h);
    g.arc(corner, top ? 0 : h, cr, 0, TAU);
    g.fill();

    // The dominant form, resting on the horizon.
    g.fillStyle = a.hex;
    g.beginPath();
    const shape = pick(r, ['disc', 'half', 'block'] as const);
    if (shape === 'disc') g.arc(cx, horizon - rad, rad, 0, TAU);
    else if (shape === 'half') g.arc(cx, horizon, rad, Math.PI, 0);
    else g.rect(cx - rad, horizon - rad * 2, rad * 2, rad * 2);
    g.fill();

    // One accent in the line colour, standing on the band beside the form.
    const len = u * int(r, 2, 4);
    if (band) {
      g.fillStyle = p.line.hex;
      const ax = left ? cx + rad + u : cx - rad - u;
      g.fillRect(ax - u * 0.12, horizon - len, u * 0.24, len);
    }

    grain(g, r, w, h, 0.05);
  },
};

// Colour field: two or three veils of stained colour meeting at soft,
// uneven edges, with a strip of raw canvas left bare at one end.
const colourField: Style = {
  kind: 'painting',
  aspects: [0.75, 0.8, 1.33],
  media: ['Oil on canvas', 'Acrylic stain on unprimed canvas', 'Oil and wax on linen'],
  years: [1951, 1976],
  draw(g, r, p, w, h) {
    fill(g, p.ground.hex, w, h);
    const colours = p.colours;
    const n = int(r, 2, 3);
    const vertical = w > h;
    const long = vertical ? w : h;
    const short = vertical ? h : w;
    const bare = long * range(r, 0.04, 0.09);
    // The first colour gets the largest veil, so the colour a title names
    // is the one that fills the canvas.
    const weights = Array.from({ length: n }, () => range(r, 0.8, 2)).sort((x, y) => y - x);
    const total = weights.reduce((s, x) => s + x, 0);

    let at = bare;
    for (let z = 0; z < n; z++) {
      const size = ((long - bare * 1.6) * (weights[z] ?? 1)) / total;
      const colour = colours[z % colours.length] as Swatch;
      const from = at - (z ? long * 0.02 : 0);
      const to = at + size;
      // Many translucent passes with jittered edges make a feathered veil.
      for (let pass = 0; pass < 9; pass++) {
        g.globalAlpha = 0.17;
        g.fillStyle = colour.hex;
        g.beginPath();
        const steps = 24;
        const wobble = () => (r() - 0.5) * long * 0.03;
        for (let i = 0; i <= steps; i++) {
          const across = short * 0.05 + ((short * 0.9) * i) / steps;
          const along = from + wobble();
          if (vertical) g.lineTo(along, across);
          else g.lineTo(across, along);
        }
        for (let i = steps; i >= 0; i--) {
          const across = short * 0.05 + ((short * 0.9) * i) / steps;
          const along = to + wobble();
          if (vertical) g.lineTo(along, across);
          else g.lineTo(across, along);
        }
        g.fill();
      }
      at = to;
    }
    g.globalAlpha = 1;
    grain(g, r, w, h, 0.07);
  },
};

// Line study: contour rings around one point on a third, drawn on paper
// with a margin. One ring is picked out in colour; hatching fills the ground
// below the rings and stops at the outermost one.
const lineStudy: Style = {
  kind: 'painting',
  aspects: [1, 1.25, 0.8],
  media: ['Graphite and ink on paper', 'Ink on drafting film', 'Pencil and gouache on paper'],
  years: [1962, 2011],
  draw(g, r, p, w, h) {
    const [a, b] = p.colours;
    const m = Math.min(w, h);
    fill(g, p.ground.hex, w, h);
    const margin = m * 0.08;
    g.save();
    g.beginPath();
    g.rect(margin, margin, w - margin * 2, h - margin * 2);
    g.clip();

    const cx = w * pick(r, [0.42, 0.58]);
    const cy = h * pick(r, [0.44, 0.5]);
    const k1 = int(r, 2, 4);
    const k2 = int(r, 5, 8);
    const a1 = range(r, 0.05, 0.12);
    const a2 = range(r, 0.02, 0.05);
    const ph1 = r() * TAU;
    const ph2 = r() * TAU;
    const wob = (t: number) => 1 + a1 * Math.sin(k1 * t + ph1) + a2 * Math.sin(k2 * t + ph2);
    const rings = int(r, 14, 22);
    // The outermost ring fits inside the margin, so the study is never
    // cropped (rule added after the issue #12 contact sheet).
    const lean = range(r, -0.3, 0.3);
    const across = Math.min(cx - margin, w - margin - cx) / (1 + a1 + a2 + Math.abs(lean));
    const down = Math.min(cy - margin, h - margin - cy) / (1 + a1 + a2);
    const step = (Math.min(across, down) * range(r, 0.88, 0.98)) / rings;
    const drift = step * lean;
    const highlight = int(r, Math.floor(rings / 2), rings - 2);

    // Adds ring i to the current path as its own closed shape.
    const ring = (i: number) => {
      for (let s = 0; s <= 160; s++) {
        const t = (s / 160) * TAU;
        const rad = i * step * wob(t);
        const x = cx + i * drift + Math.cos(t) * rad;
        const y = cy + Math.sin(t) * rad;
        if (s === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };

    // Hatching below the rings, outside the outer ring.
    g.save();
    g.beginPath();
    g.rect(0, cy, w, h);
    ring(rings);
    g.clip('evenodd');
    g.strokeStyle = p.line.hex;
    g.globalAlpha = 0.45;
    g.lineWidth = m * 0.002;
    for (let y = cy; y < h; y += step * 0.7) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    g.restore();

    g.strokeStyle = p.line.hex;
    g.lineWidth = m * 0.0035;
    g.globalAlpha = 0.85;
    for (let i = 1; i <= rings; i++) {
      if (i === highlight) continue;
      g.beginPath();
      ring(i);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = a.hex;
    g.lineWidth = m * 0.008;
    g.beginPath();
    ring(highlight);
    g.stroke();
    g.fillStyle = b.hex;
    g.beginPath();
    g.arc(cx, cy, step * 0.6, 0, TAU);
    g.fill();
    g.restore();
    grain(g, r, w, h, 0.03);
  },
};

// Figure: a sculpture photographed on its plinth against a gallery wall,
// lit from the right so it throws a soft shadow to the left.
const figure: Style = {
  kind: 'sculpture',
  aspects: [0.75, 0.8],
  media: ['Painted bronze', 'Cast iron, painted', 'Lacquered plaster', 'Bronze with enamel'],
  years: [1931, 1972],
  draw(g, r, p, w, h) {
    const [a] = p.colours;
    fill(g, p.ground.hex, w, h);
    const floor = h * 0.82;
    const cx = w * range(r, 0.46, 0.54);

    const light = g.createRadialGradient(cx, h * 0.35, 0, cx, h * 0.35, w * 0.6);
    light.addColorStop(0, 'rgba(255,255,255,0.22)');
    light.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = light;
    g.fillRect(0, 0, w, floor);
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(0, floor, w, h - floor);

    // The sculpture fills the frame: a plinth at least 0.4 of the width and a
    // figure at least half the height (rule added after the issue #12
    // contact sheet, where figures were lost in their frames).
    const pw = w * range(r, 0.4, 0.5);
    const ph = h * range(r, 0.13, 0.17);
    const top = floor - ph;
    const fh = h * range(r, 0.5, 0.58);
    const pose = pick(r, ['standing', 'stack', 'bust'] as const);
    const tilt = range(r, -0.1, 0.1);
    const parts: Array<(dx: number) => void> = [];

    if (pose === 'standing') {
      const bw = pw * range(r, 0.42, 0.6);
      const tw = pw * range(r, 0.2, 0.36);
      const body = fh * 0.72;
      parts.push((dx) => {
        g.save();
        g.translate(cx + dx, top);
        g.rotate(tilt);
        g.beginPath();
        g.moveTo(-bw / 2, 0);
        g.lineTo(bw / 2, 0);
        g.lineTo(tw / 2, -body);
        g.lineTo(-tw / 2, -body);
        g.closePath();
        g.arc(0, -body - fh * 0.12, fh * 0.1, 0, TAU);
        g.fill();
        g.restore();
      });
    } else if (pose === 'stack') {
      const blocks = int(r, 3, 4);
      const heights = Array.from({ length: blocks }, () => (fh / blocks) * range(r, 0.8, 1.05));
      parts.push((dx) => {
        let y = top;
        let bw = pw * 0.6;
        let off = 0;
        for (const [i, bh] of heights.entries()) {
          off += (i % 2 ? 1 : -1) * bw * 0.12;
          g.beginPath();
          g.roundRect(cx + dx + off - bw / 2, y - bh, bw, bh, bh * 0.3);
          g.fill();
          y -= bh;
          bw *= 0.78;
        }
      });
    } else {
      const sw = pw * range(r, 0.55, 0.75);
      parts.push((dx) => {
        g.beginPath();
        g.ellipse(cx + dx, top, sw / 2, fh * 0.22, 0, Math.PI, 0);
        g.rect(cx + dx - sw * 0.1, top - fh * 0.38, sw * 0.2, fh * 0.2);
        g.ellipse(cx + dx, top - fh * 0.58, fh * 0.15, fh * 0.21, tilt, 0, TAU);
        g.fill();
      });
    }

    // The shadow first, then the plinth, then the figure.
    g.fillStyle = 'rgba(0,0,0,0.14)';
    for (const part of parts) part(-w * 0.05);
    g.fillRect(cx - pw / 2 - w * 0.05, top, pw, ph);

    g.fillStyle = luminance(p.ground.hex) > 0.5 ? '#fbf9f4' : '#e8e1d3';
    g.fillRect(cx - pw / 2, top, pw, ph);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.fillRect(cx - pw / 2, top, pw * 0.22, ph);

    g.fillStyle = a.hex;
    for (const part of parts) part(0);
    // Shade the side away from the light.
    g.save();
    g.beginPath();
    g.rect(0, 0, cx - pw * 0.06, top);
    g.clip();
    g.fillStyle = 'rgba(0,0,0,0.2)';
    for (const part of parts) part(0);
    g.restore();
    grain(g, r, w, h, 0.03);
  },
};

// Tiles: quarter circles on a square grid, laid on the left half and
// mirrored to the right, so the pattern reads as designed.
const tiles: Style = {
  kind: 'painting',
  aspects: [1, 0.75],
  media: ['Screenprint on paper', 'Glazed ceramic tiles', 'Gouache on card'],
  years: [1966, 1994],
  draw(g, r, p, w, h) {
    fill(g, p.ground.hex, w, h);
    const cols = pick(r, [4, 6]);
    const s = w / cols;
    const rows = Math.ceil(h / s);
    const [a, b, c] = p.colours;
    const fgs = [b.hex, c.hex, p.line.hex];
    for (let i = 0; i < cols / 2; i++) {
      for (let j = 0; j < rows; j++) {
        const q = int(r, 0, 3);
        const bg = (i + j) % 2 ? p.ground.hex : a.hex;
        const fg = pick(r, fgs);
        for (const [col, flip] of [[i, false], [cols - 1 - i, true]] as const) {
          const x = col * s;
          const y = j * s;
          g.fillStyle = bg;
          g.fillRect(x, y, s, s);
          const right = (q % 2 === 1) !== flip;
          const ox = x + (right ? s : 0);
          const oy = y + (q > 1 ? s : 0);
          g.save();
          g.beginPath();
          g.rect(x, y, s, s);
          g.clip();
          g.fillStyle = fg;
          g.beginPath();
          g.arc(ox, oy, s, 0, TAU);
          g.fill();
          g.restore();
        }
      }
    }
    g.strokeStyle = p.ground.hex;
    g.lineWidth = Math.max(1, s * 0.03);
    for (let i = 1; i < cols; i++) {
      g.beginPath();
      g.moveTo(i * s, 0);
      g.lineTo(i * s, h);
      g.stroke();
    }
    for (let j = 1; j < rows; j++) {
      g.beginPath();
      g.moveTo(0, j * s);
      g.lineTo(w, j * s);
      g.stroke();
    }
    grain(g, r, w, h, 0.04);
  },
};

export const STYLES: Readonly<Record<StyleId, Style>> = {
  'hard-edge': hardEdge,
  'colour-field': colourField,
  'line-study': lineStudy,
  figure,
  tiles,
};

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];
