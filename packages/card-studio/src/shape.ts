import { BufferGeometry, Float32BufferAttribute } from 'three';

/** A bank card in centimetres, a little thicker than a real one so that its edge can be seen. */
export const CARD = { width: 8.56, height: 5.398, radius: 0.36, depth: 0.1 } as const;

/**
 * A flat plate with round corners and rounded edges. Three parts, for three materials: front, back and edge.
 * The picture runs on over the edge, so there is no white line around it.
 */
export function plate(width: number, height: number, radius: number, depth: number, bevel: number): BufferGeometry {
  const CORNER = 14, ROUND = 4;
  const outline: { x: number; y: number; nx: number; ny: number }[] = [];
  const cx = width / 2 - radius, cy = height / 2 - radius;
  for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) {
    for (let i = 0; i <= CORNER; i++) {
      const a = ((from + i / CORNER) * Math.PI) / 2;
      outline.push({ x: sx * cx, y: sy * cy, nx: Math.cos(a), ny: Math.sin(a) });
    }
  }
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
  const point = (x: number, y: number, z: number, nx: number, ny: number, nz: number, mirror = false) => {
    position.push(x, y, z);
    normal.push(nx, ny, nz);
    uv.push((mirror ? -x : x) / width + 0.5, y / height + 0.5);
    return position.length / 3 - 1;
  };
  const n = outline.length;
  const groups: [number, number][] = [];
  for (const side of [1, -1]) {
    const start = index.length;
    const middle = point(0, 0, (side * depth) / 2, 0, 0, side, side < 0);
    const ring = outline.map((o) => point(o.x + o.nx * (radius - bevel), o.y + o.ny * (radius - bevel), (side * depth) / 2, 0, 0, side, side < 0));
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      if (side > 0) index.push(middle, a, b);
      else index.push(middle, b, a);
    }
    groups.push([start, index.length - start]);
  }
  const start = index.length;
  const rings: number[][] = [];
  for (let k = 0; k <= ROUND * 2 + 1; k++) {
    const front = k <= ROUND;
    const a = front ? (Math.PI / 2) * (1 - k / ROUND) : -(Math.PI / 2) * ((k - ROUND - 1) / ROUND);
    const out = radius - bevel + bevel * Math.cos(a);
    const z = (front ? 1 : -1) * (depth / 2 - bevel) + bevel * Math.sin(a);
    rings.push(outline.map((o) => point(o.x + o.nx * out, o.y + o.ny * out, z, o.nx * Math.cos(a), o.ny * Math.cos(a), Math.sin(a))));
  }
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      index.push(rings[k][i], rings[k + 1][i], rings[k + 1][j], rings[k][i], rings[k + 1][j], rings[k][j]);
    }
  }
  groups.push([start, index.length - start]);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(position, 3));
  shape.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  groups.forEach(([from, count], i) => shape.addGroup(from, count, i));
  return shape;
}
