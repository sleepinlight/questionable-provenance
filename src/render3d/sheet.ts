// The blueprint sheet the museum stands on (SPEC.md 8), drawn in Canvas 2D:
// drafting grid, site and street, walls as linework, rooms either surveyed
// (named, lightly filled) or hatched and marked "not surveyed", door swings,
// dimension lines, a north arrow, the title block and the crew's notes.

import type { Fixture, MuseumMap, Point } from '../sim/index.ts';
import type { Layout } from './layout.ts';
import { COLOURS, FONT, SIZE, type SharedColours } from './theme.ts';

export interface SheetInput {
  layout: Layout;
  surveyed: ReadonlySet<number>;
  fixtures: readonly Fixture[];
  /** Where the target lies, for the crew's note, or null once taken. */
  target: Point | null;
}

/** Sheet size in tiles, and where tile (0, 0) sits on it. */
export function sheetBounds(map: MuseumMap): { x0: number; z0: number; w: number; d: number } {
  const m = SIZE.margin;
  return { x0: -m, z0: -m, w: map.width + 2 * m, d: map.height + 2 * m };
}

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** Text in capitals with letter spacing, as on a drafting sheet. */
function spaced(g: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number): void {
  const chars = [...text];
  const widths = chars.map((ch) => g.measureText(ch).width + gap);
  const total = widths.reduce((a, b) => a + b, 0) - gap;
  let cx = g.textAlign === 'center' ? x - total / 2 : g.textAlign === 'right' ? x - total : x;
  const align = g.textAlign;
  g.textAlign = 'left';
  chars.forEach((ch, i) => {
    g.fillText(ch, cx, y);
    cx += widths[i] as number;
  });
  g.textAlign = align;
}

export function drawSheet(canvas: HTMLCanvasElement, input: SheetInput, colours: SharedColours): void {
  const { layout, surveyed, fixtures } = input;
  const { map } = layout;
  const P = SIZE.sheetPx;
  const b = sheetBounds(map);
  canvas.width = b.w * P;
  canvas.height = b.d * P;
  const g = canvas.getContext('2d');
  if (!g) return;
  const X = (x: number) => (x - b.x0) * P;
  const Z = (z: number) => (z - b.z0) * P;
  const ink = (a: number) => rgba(colours.ink, a);
  const t = (x: number, y: number) => map.terrain[y * map.width + x];

  g.fillStyle = colours.paper;
  g.fillRect(0, 0, canvas.width, canvas.height);

  // Drafting grid, stronger every five tiles, aligned with the board.
  g.lineWidth = 1;
  for (let i = 0; i <= b.w; i++) {
    g.strokeStyle = ink((i + b.x0) % 5 === 0 ? 0.11 : 0.05);
    g.beginPath(); g.moveTo(i * P, 0); g.lineTo(i * P, canvas.height); g.stroke();
  }
  for (let i = 0; i <= b.d; i++) {
    g.strokeStyle = ink((i + b.z0) % 5 === 0 ? 0.11 : 0.05);
    g.beginPath(); g.moveTo(0, i * P); g.lineTo(canvas.width, i * P); g.stroke();
  }
  g.strokeStyle = ink(0.35);
  g.lineWidth = 2;
  g.strokeRect(P * 0.6, P * 0.6, canvas.width - P * 1.2, canvas.height - P * 1.2);

  // The site: street, hedges and the van's bay.
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const kind = t(x, y);
      if (kind === 'street') {
        g.fillStyle = ink(0.04);
        g.fillRect(X(x), Z(y), P, P);
        // Kerb lines where the street meets anything else.
        g.strokeStyle = ink(0.6);
        g.lineWidth = 2.5;
        if (y > 0 && t(x, y - 1) !== 'street' && t(x, y - 1) !== 'van') { g.beginPath(); g.moveTo(X(x), Z(y)); g.lineTo(X(x + 1), Z(y)); g.stroke(); }
        if (y < map.height - 1 && t(x, y + 1) !== 'street' && t(x, y + 1) !== 'van') { g.beginPath(); g.moveTo(X(x), Z(y + 1)); g.lineTo(X(x + 1), Z(y + 1)); g.stroke(); }
      } else if (kind === 'hedge') {
        g.save();
        g.beginPath(); g.rect(X(x), Z(y), P, P); g.clip();
        g.strokeStyle = ink(0.3); g.lineWidth = 1;
        for (let k = -P; k < P * 2; k += 8) { g.beginPath(); g.moveTo(X(x) + k, Z(y)); g.lineTo(X(x) + k - P, Z(y + 1)); g.stroke(); }
        g.restore();
        g.strokeStyle = ink(0.5); g.strokeRect(X(x) + 3, Z(y) + 3, P - 6, P - 6);
      } else if (kind === 'ground' && (x * 7 + y * 13) % 5 === 0) {
        g.fillStyle = ink(0.12);
        g.fillRect(X(x + 0.5) - 1, Z(y + 0.5) - 1, 2, 2);
      }
    }
  }
  if (layout.van.length) {
    const vx0 = Math.min(...layout.van.map((v) => v.x0)), vx1 = Math.max(...layout.van.map((v) => v.x1));
    const vz0 = Math.min(...layout.van.map((v) => v.z0)), vz1 = Math.max(...layout.van.map((v) => v.z1));
    g.strokeStyle = ink(0.75); g.lineWidth = 2; g.setLineDash([10, 6]);
    g.strokeRect(X(vx0) + 3, Z(vz0) + 3, (vx1 - vx0) * P - 6, (vz1 - vz0) * P - 6);
    g.setLineDash([]);
  }
  // Street label along the widest run of street, if there is one.
  const streetRows = [...Array(map.height).keys()].filter((y) => [...Array(map.width).keys()].filter((x) => t(x, y) === 'street').length > map.width / 2);
  if (streetRows.length) {
    const y = streetRows[0] as number;
    g.fillStyle = ink(0.4); g.font = `${Math.round(P * 0.34)}px ${FONT.mono}`; g.textAlign = 'left';
    spaced(g, 'STREET', X(map.width - 6), Z(y + 0.68), 6);
  }

  // Rooms: surveyed ones lightly filled with their name in the corner; the
  // rest hatched and labelled as a planner's guess.
  const unsurveyed = new Set(layout.rooms.filter((r) => !surveyed.has(r.id)).map((r) => r.id));
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const room = map.roomOf[y * map.width + x] ?? -1;
      if (room < 0 && t(x, y) !== 'floor') continue;
      if (room >= 0 && unsurveyed.has(room)) {
        g.save(); g.beginPath(); g.rect(X(x), Z(y), P, P); g.clip();
        g.strokeStyle = ink(0.07); g.lineWidth = 1;
        for (let k = -P; k < P; k += 12) { g.beginPath(); g.moveTo(X(x) + k, Z(y)); g.lineTo(X(x) + k + P, Z(y + 1)); g.stroke(); }
        g.restore();
      } else {
        g.fillStyle = COLOURS.surveyed;
        g.fillRect(X(x), Z(y), P, P);
        if ((x + y) % 2) { g.fillStyle = ink(0.035); g.fillRect(X(x), Z(y), P, P); }
      }
    }
  }

  // Walls as linework: hatched poché for solid masonry, a fill for the rest,
  // and a heavy line wherever a wall meets anything that is not a wall.
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (t(x, y) !== 'wall') continue;
      g.fillStyle = ink(0.16);
      g.fillRect(X(x), Z(y), P, P);
    }
  }
  g.save();
  g.strokeStyle = ink(0.2); g.lineWidth = 1;
  for (const p of layout.poche) {
    g.save(); g.beginPath(); g.rect(X(p.x), Z(p.y), P, P); g.clip();
    for (let k = -P; k < P * 2; k += 7) { g.beginPath(); g.moveTo(X(p.x) + k, Z(p.y)); g.lineTo(X(p.x) + k - P, Z(p.y + 1)); g.stroke(); }
    g.restore();
  }
  g.restore();
  g.strokeStyle = ink(0.92); g.lineWidth = 3; g.lineCap = 'square';
  g.beginPath();
  for (let y = 0; y <= map.height; y++) {
    for (let x = 0; x <= map.width; x++) {
      const here = y < map.height && x < map.width && t(x, y) === 'wall';
      const up = y > 0 && x < map.width && t(x, y - 1) === 'wall';
      const left = x > 0 && y < map.height && t(x - 1, y) === 'wall';
      if (x < map.width && here !== up) { g.moveTo(X(x), Z(y)); g.lineTo(X(x + 1), Z(y)); }
      if (y < map.height && here !== left) { g.moveTo(X(x), Z(y)); g.lineTo(X(x), Z(y + 1)); }
    }
  }
  g.stroke();

  // Door swings: a quarter arc from the hinge, as on a floor plan.
  g.lineWidth = 1.5;
  for (const f of fixtures) {
    if (f.kind !== 'door') continue;
    const { x, y } = f.pos;
    const horizontal = t(x - 1, y) === 'wall' && t(x + 1, y) === 'wall';
    g.fillStyle = colours.paper;
    g.strokeStyle = ink(f.locked ? 0.95 : 0.7);
    g.beginPath();
    if (horizontal) { g.moveTo(X(x), Z(y + 1)); g.arc(X(x), Z(y + 1), P, -Math.PI / 2, 0); }
    else { g.moveTo(X(x + 1), Z(y)); g.arc(X(x + 1), Z(y), P, Math.PI / 2, Math.PI); }
    g.closePath(); g.fill(); g.stroke();
  }

  // Room names, drawn after the walls so they sit on top.
  for (const r of layout.rooms) {
    if (r.tiles === 0) continue;
    const w = r.x1 - r.x0 + 1, d = r.y1 - r.y0 + 1;
    if (surveyed.has(r.id)) {
      g.fillStyle = ink(0.45); g.font = `${Math.round(P * 0.24)}px ${FONT.mono}`; g.textAlign = 'left';
      spaced(g, r.name.toUpperCase(), X(r.x0 + 0.25), Z(r.y1 + 0.82), 3);
    } else {
      const small = Math.min(w, d) <= 3;
      g.save();
      g.translate(X(r.x0 + w / 2), Z(r.y0 + d / 2));
      if (d > w * 2) g.rotate(Math.PI / 2);
      g.fillStyle = ink(0.8); g.textAlign = 'center';
      g.font = `600 ${Math.round(P * (small ? 0.24 : 0.36))}px ${FONT.mono}`;
      spaced(g, r.name.toUpperCase(), 0, small ? P * 0.08 : -P * 0.06, small ? 2 : 5);
      if (!small) {
        g.fillStyle = ink(0.45); g.font = `${Math.round(P * 0.22)}px ${FONT.mono}`;
        spaced(g, 'NOT SURVEYED', 0, P * 0.38, 4);
      }
      g.restore();
    }
  }

  // Dimension lines along the building, in millimetres at a metre a tile.
  const { x0, y0, x1, y1 } = layout.building;
  const dim = (ax: number, az: number, bx: number, bz: number, label: string) => {
    g.strokeStyle = ink(0.5); g.lineWidth = 1;
    g.beginPath(); g.moveTo(X(ax), Z(az)); g.lineTo(X(bx), Z(bz)); g.stroke();
    for (const [px, pz] of [[ax, az], [bx, bz]] as const) {
      g.beginPath(); g.moveTo(X(px) - 6, Z(pz) + 6); g.lineTo(X(px) + 6, Z(pz) - 6); g.stroke();
    }
    g.fillStyle = ink(0.55); g.font = `${Math.round(P * 0.22)}px ${FONT.mono}`; g.textAlign = 'center';
    g.save(); g.translate(X((ax + bx) / 2), Z((az + bz) / 2));
    if (ax === bx) g.rotate(-Math.PI / 2);
    g.fillText(label, 0, -8);
    g.restore();
  };
  const mm = (n: number) => `${n} 000`;
  dim(x0, -0.6, x1 + 1, -0.6, mm(x1 + 1 - x0));
  dim(-0.6, y0, -0.6, y1 + 1, mm(y1 + 1 - y0));

  // North arrow, top left.
  const nx = X(-SIZE.margin + 1.6), nz = Z(-SIZE.margin + 1.9);
  g.strokeStyle = ink(0.7); g.lineWidth = 2;
  g.beginPath(); g.arc(nx, nz, P * 0.6, 0, Math.PI * 2); g.stroke();
  g.fillStyle = ink(0.8);
  g.beginPath(); g.moveTo(nx, nz - P * 0.75); g.lineTo(nx + P * 0.3, nz + P * 0.25); g.lineTo(nx - P * 0.3, nz + P * 0.25); g.closePath(); g.fill();
  g.font = `600 ${Math.round(P * 0.32)}px ${FONT.mono}`; g.textAlign = 'center';
  g.fillText('N', nx, nz - P * 0.9);

  // Title block, bottom right.
  const tw = P * 8.6, th = P * 2.4;
  const tx = canvas.width - P * 0.6 - tw - P * 0.4, tz = canvas.height - P * 0.6 - th - P * 0.4;
  g.fillStyle = colours.paper; g.fillRect(tx, tz, tw, th);
  g.strokeStyle = ink(0.95); g.lineWidth = 2; g.strokeRect(tx, tz, tw, th);
  g.lineWidth = 1; g.beginPath();
  g.moveTo(tx, tz + th * 0.45); g.lineTo(tx + tw, tz + th * 0.45);
  g.moveTo(tx, tz + th * 0.72); g.lineTo(tx + tw, tz + th * 0.72);
  g.moveTo(tx + tw * 0.5, tz + th * 0.72); g.lineTo(tx + tw * 0.5, tz + th);
  g.stroke();
  g.textAlign = 'left';
  g.fillStyle = ink(0.95); g.font = `600 ${Math.round(P * 0.4)}px ${FONT.mono}`;
  spaced(g, 'QUESTIONABLE PROVENANCE', tx + 16, tz + th * 0.3, 3);
  g.fillStyle = ink(0.7); g.font = `${Math.round(P * 0.24)}px ${FONT.mono}`;
  spaced(g, `${map.name.toUpperCase()} — SITE AND GROUND FLOOR`, tx + 16, tz + th * 0.63, 1.5);
  spaced(g, `SHEET ${map.id.replace(/\D+/g, '') || '1'}`, tx + 16, tz + th * 0.9, 2);
  spaced(g, 'SCALE 1:100', tx + tw * 0.5 + 16, tz + th * 0.9, 2);

  // The crew's notes, in amber handwriting.
  g.fillStyle = COLOURS.note; g.strokeStyle = COLOURS.note; g.lineWidth = 2.5; g.textAlign = 'center';
  g.font = `italic ${Math.round(P * 0.46)}px ${FONT.hand}`;
  if (input.target) {
    const room = layout.rooms[map.roomOf[input.target.y * map.width + input.target.x] ?? -1];
    // Below the building, under the target's room, with an arrow up to it.
    const ax = room ? (room.x0 + room.x1 + 1) / 2 : input.target.x + 0.5;
    const az = y1 + 1.9;
    g.fillText('the one we want', X(ax), Z(az));
    g.beginPath(); g.moveTo(X(ax), Z(az - 0.45)); g.quadraticCurveTo(X(ax - 0.2), Z(y1 + 1), X(input.target.x + 0.5), Z(y1 + 0.95)); g.stroke();
  }
  if (layout.van.length) {
    const vx0 = Math.min(...layout.van.map((v) => v.x0)), vx1 = Math.max(...layout.van.map((v) => v.x1));
    const vz0 = Math.min(...layout.van.map((v) => v.z0)), vz1 = Math.max(...layout.van.map((v) => v.z1));
    g.beginPath();
    g.ellipse(X((vx0 + vx1) / 2), Z((vz0 + vz1) / 2), ((vx1 - vx0) / 2 + 0.5) * P, ((vz1 - vz0) / 2 + 0.35) * P, -0.04, 0.2, Math.PI * 2.05);
    g.stroke();
    g.textAlign = 'left';
    g.fillText('in & out', X(vx1 + 0.8), Z((vz0 + vz1) / 2 + 0.2));
  }
}
