// Drawing maths for the puzzle pictures. Coordinates follow the generators in src/core/iq/gen: the
// 3D drawings look from the front (-y), the right (+x) and above (+z), and cube faces use the same
// right/down frames as cubeNet.ts, so a picture shows exactly what the solver checked.

import type { Block } from '../../../core/iq/gen/rotation.ts';
import type { Mark } from '../../../core/iq/gen/cubeNet.ts';
import type { ShapeKind } from '../../../core/iq/gen/matrix.ts';

export type Point = [number, number];
type Vec = [number, number, number];

// Screen right and screen up for a viewer at (1, -1, 1).
const RIGHT: Vec = [Math.SQRT1_2, Math.SQRT1_2, 0];
const UP: Vec = [-1 / Math.sqrt(6), 1 / Math.sqrt(6), 2 / Math.sqrt(6)];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A 3D point on screen (y grows downward, as in SVG). */
export function project(p: readonly number[]): Point {
  return [dot(p, RIGHT), -dot(p, UP)];
}

export type Side = 'top' | 'front' | 'right';

// Corners of each visible face of the unit cube, and the neighbour that would cover it.
const FACES: Record<Side, { corners: Vec[]; cover: Vec }> = {
  top: { corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], cover: [0, 0, 1] },
  right: { corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], cover: [1, 0, 0] },
  front: { corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], cover: [0, -1, 0] }
};

export interface BlockFace {
  block: Block;
  side: Side;
  points: Point[];
}

/** The faces to paint, far cubes first, so nearer cubes cover them. */
export function blockFaces(blocks: readonly Block[]): BlockFace[] {
  const set = new Set(blocks.map((b) => b.join(',')));
  const depth = (b: Block) => b[0] - b[1] + b[2];
  const out: BlockFace[] = [];
  for (const b of [...blocks].sort((p, q) => depth(p) - depth(q))) {
    for (const side of ['front', 'right', 'top'] as const) {
      const { corners, cover } = FACES[side];
      if (set.has([b[0] + cover[0], b[1] + cover[1], b[2] + cover[2]].join(','))) continue;
      out.push({ block: b, side, points: corners.map((c) => project([b[0] + c[0], b[1] + c[1], b[2] + c[2]])) });
    }
  }
  return out;
}

/** The smallest box around every corner of the given shapes, on screen. */
export function bounds(shapes: readonly (readonly Block[])[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts = shapes.flatMap((blocks) => blockFaces(blocks).flatMap((f) => f.points));
  return {
    minX: Math.min(...pts.map((p) => p[0])),
    minY: Math.min(...pts.map((p) => p[1])),
    maxX: Math.max(...pts.map((p) => p[0])),
    maxY: Math.max(...pts.map((p) => p[1]))
  };
}

// The frames cubeNet.ts reads each visible face with: its outward side, screen right and down.
const SIDE_FRAMES: Record<Side, { corner: Vec; R: Vec; D: Vec }> = {
  top: { corner: [0, 1, 1], R: [1, 0, 0], D: [0, -1, 0] },
  front: { corner: [0, 0, 1], R: [1, 0, 0], D: [0, 0, -1] },
  right: { corner: [1, 0, 1], R: [0, 1, 0], D: [0, 0, -1] }
};

/** SVG matrix(a b c d e f) that lays a face's own square (0..1 right, 0..1 down) onto a cube of `size`. */
export function faceMatrix(side: Side, size: number): [number, number, number, number, number, number] {
  const { corner, R, D } = SIDE_FRAMES[side];
  const [r0, r1] = project(R);
  const [d0, d1] = project(D);
  const [e, f] = project(corner);
  return [r0 * size, r1 * size, d0 * size, d1 * size, e * size, f * size];
}

/** Turns points clockwise (on screen) about a centre. */
export function turnPoints(polys: readonly (readonly Point[])[], deg: number, center: Point = [50, 50]): Point[][] {
  const t = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(t), Math.sin(t)];
  return polys.map((poly) =>
    poly.map(([x, y]) => {
      const dx = x - center[0];
      const dy = y - center[1];
      return [center[0] + dx * cos - dy * sin, center[1] + dx * sin + dy * cos] as Point;
    })
  );
}

function circlePoints(cx: number, cy: number, r: number, n = 20): Point[] {
  return Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as Point);
}

/**
 * The cube marks in a 100 x 100 face, drawn upright (turn 0). None of them looks the same after a
 * quarter turn, so a turned face is always visible.
 */
export const MARK_POLYGONS: Record<Mark, Point[][]> = {
  arrow: [[[50, 14], [80, 46], [61, 46], [61, 86], [39, 86], [39, 46], [20, 46]]],
  flag: [[[22, 14], [31, 14], [31, 86], [22, 86]], [[31, 14], [80, 30], [31, 46]]],
  dot: [circlePoints(50, 27, 12)],
  half: [[[0, 0], [100, 0], [100, 50], [0, 50]]],
  corner: [[[12, 12], [58, 12], [12, 58]]],
  bar: [[[22, 22], [78, 22], [78, 35], [22, 35]]]
};

export const pointsAttr = (poly: readonly Point[]) => poly.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** A matrix-puzzle shape of radius r, centred on 0,0, before any turn. */
export function shapePoints(kind: Exclude<ShapeKind, 'circle'>, r: number): Point[] {
  const ring = (n: number, start: number, radius = r) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((start + (360 / n) * i) * Math.PI) / 180;
      return [radius * Math.cos(a), radius * Math.sin(a)] as Point;
    });
  switch (kind) {
    case 'square': {
      const h = r * Math.SQRT1_2;
      return [[-h, -h], [h, -h], [h, h], [-h, h]];
    }
    case 'diamond':
      return [[0, -r], [r, 0], [0, r], [-r, 0]];
    case 'triangle':
      return ring(3, -90);
    case 'hexagon':
      return ring(6, 0);
    case 'star': {
      const outer = ring(5, -90);
      const inner = ring(5, -54, r * 0.45);
      return outer.flatMap((p, i) => [p, inner[i]]);
    }
  }
}

/** Where a cell's shapes sit (in a 100 x 100 cell) and how much they shrink, by how many there are. */
export function slots(n: number): { at: Point[]; scale: number } {
  if (n <= 1) return { at: [[50, 50]], scale: 1 };
  if (n === 2) return { at: [[29, 50], [71, 50]], scale: 0.62 };
  return { at: [[29, 31], [71, 31], [50, 71]], scale: 0.58 };
}

/** Radius of a size 1-3 shape on its own in a cell. */
export const SIZE_R = { 1: 15, 2: 23, 3: 31 } as const;
