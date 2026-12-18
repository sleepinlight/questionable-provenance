// Tall room features: a column, a free-standing partition hung with art on
// both faces, a sculpture on a plinth. They block sight, so they follow the
// cutaway rule (layout.ts, cutawayHeight; tallHeight below): with anything walkable behind them
// from the camera they drop to a stub, with their full height outlined, and
// stand tall only in front of walls or other tall features.
// Partitions and plinths join neighbouring tiles of the same look into one
// piece. They rise with their room's walls.

import { CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, OctahedronGeometry, TorusGeometry } from 'three';
import { makeArtwork } from '../../art/index.ts';
import { joins, type Joins } from '../../look/index.ts';
import type { Fixture, MuseumMap, Point } from '../../sim/index.ts';
import { cutawayHeight, featureBody, type Box } from '../layout.ts';
import { boxMesh, boxOutline, lambert } from '../mesh.ts';
import { framedPainting, paintingFor } from '../paintings.ts';
import { COLOURS, FEATURE, SIZE } from '../theme.ts';
import { look } from './look.ts';

type Tall = Extract<Fixture, { kind: 'tall' }>;

// Shared by every tall feature for the module's life, so Scenery.dispose() leaves them alone.
const shaft = new CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0);
const pieces = [new TorusGeometry(0.5, 0.2, 6, 12), new ConeGeometry(0.5, 1, 4), new OctahedronGeometry(0.5)];
for (const g of [shaft, ...pieces]) g.userData.shared = true;

/**
 * A tall feature's height by the cutaway rule. Tiles under other known tall
 * features are never stood on, so a column in a corner or a partition along a
 * wall, or behind another tall feature, stands tall. A sculpture's plinth group
 * stands as one piece, so its own tiles do not count.
 */
export function tallHeight(map: MuseumMap, f: Tall, known: readonly Fixture[]): number {
  const solid = (x: number, y: number) =>
    known.some((o) => o.kind === 'tall' && o.pos.x === x && o.pos.y === y && !(f.look === 'sculpture' && o.look === 'sculpture'));
  return cutawayHeight(map, f.pos, solid, FEATURE.tall);
}

/** A column's round shaft, standing on its tile from y0. */
function drum(at: Point, h: number, y0 = 0, r: number = FEATURE.column.r): Mesh {
  const m = new Mesh(shaft, lambert(COLOURS.wall));
  m.position.set(at.x + 0.5, y0, at.y + 0.5);
  m.scale.set(r, h, r);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A partition's slab on one tile: an arm toward each joined side, out to the tile's edge. */
function partitionArms(at: Point, j: Joins, h: number): Box[] {
  const { t } = FEATURE.partition, i = FEATURE.inset;
  const cx = at.x + 0.5, cz = at.y + 0.5;
  const ns = j.n || j.s, ew = j.e || j.w || !ns;
  // A straight run ends at the inset; at a corner the arms meet in the middle.
  const end = (joined: boolean, edge: number, inward: number, mid: number) => (joined ? edge : ns && ew ? mid : edge + inward);
  const arms: Box[] = [];
  if (ns) arms.push({ x0: cx - t / 2, x1: cx + t / 2, z0: end(j.n, at.y, i, cz - t / 2), z1: end(j.s, at.y + 1, -i, cz + t / 2), h });
  if (ew) arms.push({ x0: end(j.w, at.x, i, cx - t / 2), x1: end(j.e, at.x + 1, -i, cx + t / 2), z0: cz - t / 2, z1: cz + t / 2, h });
  return arms;
}

/** The boxes a tall feature's body fills on its tile, at height h. */
function bodies(f: Tall, j: Joins, h: number): Box[] {
  const { x, y } = f.pos;
  switch (f.look) {
    case 'column': {
      const r = FEATURE.column.r;
      return [{ x0: x + 0.5 - r, x1: x + 0.5 + r, z0: y + 0.5 - r, z1: y + 0.5 + r, h }];
    }
    case 'partition':
      return partitionArms(f.pos, j, h);
    case 'sculpture':
      return [featureBody(f.pos, j, h)];
  }
}

look({
  kind: 'tall',
  build(f, layout) {
    const { map } = layout;
    const room = map.roomOf[f.pos.y * map.width + f.pos.x] ?? -1;
    const group = new Group();
    const textures: CanvasTexture[] = [];
    let drawn = '';

    const draw = (f: Tall, j: Joins, h: number) => {
      const full = h >= FEATURE.tall;
      for (const t of textures.splice(0)) t.dispose();
      group.clear();
      const stone = lambert(COLOURS.wall);
      if (!full) {
        // The cutaway: a stub of the body, and its full height as an outline.
        if (f.look === 'column') group.add(drum(f.pos, h));
        else for (const b of bodies(f, j, h)) group.add(boxMesh(b, stone));
        for (const b of bodies(f, j, FEATURE.tall)) group.add(boxOutline(b));
        return;
      }
      const cx = f.pos.x + 0.5, cz = f.pos.y + 0.5;
      switch (f.look) {
        case 'column': {
          const { r, base, capital } = FEATURE.column;
          const [b] = bodies(f, j, base);
          group.add(boxMesh(b as Box, stone));
          group.add(drum(f.pos, h - base - capital, base, r * 0.8), boxMesh({ ...(b as Box), h: capital }, stone, h - capital));
          break;
        }
        case 'partition': {
          for (const b of bodies(f, j, h)) group.add(boxMesh(b, stone));
          // One painting on each face of a straight run, none at a corner.
          const ns = j.n || j.s, ew = j.e || j.w || !ns;
          if (ns && ew) break;
          for (const side of [1, -1]) {
            const art = framedPainting(paintingFor(`${map.id}:partition:${f.pos.x}:${f.pos.y}:${side}`), 0.6, 0.45, textures);
            const off = side * (FEATURE.partition.t / 2 + 0.005);
            art.position.set(ns ? cx + off : cx, SIZE.wallTall * 0.55, ns ? cz : cz + off);
            art.rotation.y = ns ? (side * Math.PI) / 2 : side > 0 ? 0 : Math.PI;
            group.add(art);
          }
          break;
        }
        case 'sculpture': {
          const plinth = FEATURE.sculpture.plinth;
          const [b] = bodies(f, j, plinth);
          group.add(boxMesh(b as Box, stone));
          // The piece stands on the north-west tile of a plinth group.
          if (j.n || j.w) break;
          const art = makeArtwork(`${map.id}:sculpture:${f.pos.x}:${f.pos.y}`);
          const geo = pieces[Math.floor(art.year) % pieces.length] as (typeof pieces)[number];
          const m = new Mesh(geo, lambert(art.palette.colours[0].hex));
          const w = 1 - 2 * FEATURE.inset, ph = h - plinth;
          m.position.set(cx, plinth + ph / 2, cz);
          m.scale.set(w * 0.7, ph * 0.9, w * 0.7);
          m.castShadow = true;
          group.add(m);
          break;
        }
      }
    };

    return {
      object: group,
      owners: room >= 0 ? [room] : [],
      update(f, _occupied, known) {
        const j = joins(known, f);
        // Another tall feature behind this one, once known, can let it stand tall.
        const h = tallHeight(map, f, known);
        const key = `${j.n}${j.e}${j.s}${j.w}${h}`;
        if (key === drawn) return;
        drawn = key;
        draw(f, j, h);
      },
    };
  },
  // Solid on the floor plan, as walls are.
  sheet(g, f, { X, Z, ink, known }) {
    g.fillStyle = ink(0.85);
    for (const b of bodies(f, joins(known, f), 0)) {
      if (f.look === 'column') {
        g.beginPath();
        g.arc(X((b.x0 + b.x1) / 2), Z((b.z0 + b.z1) / 2), (X(b.x1) - X(b.x0)) / 2, 0, Math.PI * 2);
        g.fill();
      } else g.fillRect(X(b.x0), Z(b.z0), X(b.x1) - X(b.x0), Z(b.z1) - Z(b.z0));
    }
  },
});
