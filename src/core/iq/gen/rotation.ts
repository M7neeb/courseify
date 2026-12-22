// Mental rotation: which option is the target shape turned, not flipped? Level 1-2 use flat shapes
// turned in the plane; higher levels use 3D shapes made of cubes. Every puzzle has a mirror image
// among the wrong options, which is the classic trap (Shepard and Metzler).

import { pick, shuffle } from '../rng.ts';

export type Block = [number, number, number];
type Level = 1 | 2 | 3 | 4 | 5 | 6;
type Matrix = number[][];

function det(m: Matrix): number {
  return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
}

/** The 24 ways to turn a cube. */
export const ROTATIONS: Matrix[] = (() => {
  const out: Matrix[] = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) {
    for (let signs = 0; signs < 8; signs++) {
      const m = [0, 1, 2].map((row) => [0, 0, 0].map((_, col) => (col === p[row] ? ((signs >> row) & 1 ? -1 : 1) : 0)));
      if (det(m) === 1) out.push(m);
    }
  }
  return out;
})();

/** Turns that keep a flat shape flat and face up: the four quarter turns about the z axis. */
const FLAT_ROTATIONS = ROTATIONS.filter((m) => m[2][2] === 1);

export function rotate(m: Matrix, v: readonly number[]): Block {
  return [0, 1, 2].map((r) => m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2]) as Block;
}

function normalize(blocks: readonly Block[]): Block[] {
  const min = [0, 1, 2].map((i) => Math.min(...blocks.map((b) => b[i])));
  return blocks.map((b) => [b[0] - min[0], b[1] - min[1], b[2] - min[2]] as Block).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
}

const keyOf = (blocks: readonly Block[]) => normalize(blocks).map((b) => b.join(',')).join(' ');
const isFlat = (blocks: readonly Block[]) => blocks.every((b) => b[2] === 0);

function sameShape(a: readonly Block[], b: readonly Block[]): boolean {
  if (a.length !== b.length) return false;
  const group = isFlat(a) && isFlat(b) ? FLAT_ROTATIONS : ROTATIONS;
  const target = keyOf(b);
  return group.some((m) => keyOf(a.map((v) => rotate(m, v))) === target);
}

const mirror = (blocks: readonly Block[]) => blocks.map((b) => [-b[0], b[1], b[2]] as Block);

export function isMirrorOf(blocks: readonly Block[], target: readonly Block[]): boolean {
  return sameShape(blocks, mirror(target));
}

export interface RotationSpec {
  target: Block[];
  view: number;
}
export interface RotationOption {
  blocks: Block[];
  view: number;
}

export function solveRotation(spec: RotationSpec, options: RotationOption[]): number[] {
  return options.map((o, i) => (sameShape(o.blocks, spec.target) ? i : -1)).filter((i) => i >= 0);
}

/** The drawing looks from the front, right and above, so each cube shows its top, front and right faces. */
const VIEW: Block = [1, -1, 1];
const SHOWN_FACES: ((u: number, v: number) => number[])[] = [(u, v) => [u, v, 1], (u, v) => [u, 0, v], (u, v) => [1, u, v]];

/** Does the ray from p towards the viewer pass through the unit cube at b? */
function rayHits(p: number[], b: Block): boolean {
  let near = 1e-6;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    const t0 = (b[i] - p[i]) / VIEW[i];
    const t1 = (b[i] + 1 - p[i]) / VIEW[i];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return far - near > 1e-6;
}

/** For each cube, the share of its three drawn faces that nothing else covers (0 = hidden). */
export function visibleShares(blocks: readonly Block[]): number[] {
  const steps = [0.1, 0.3, 0.5, 0.7, 0.9];
  return blocks.map((b, i) => {
    let seen = 0;
    let total = 0;
    for (const face of SHOWN_FACES) {
      for (const u of steps) {
        for (const v of steps) {
          const q = face(u, v);
          const p = [b[0] + q[0], b[1] + q[1], b[2] + q[2]];
          total++;
          if (!blocks.some((o, j) => j !== i && rayHits(p, o))) seen++;
        }
      }
    }
    return seen / total;
  });
}

// Every cube must show a fair part of itself, or a wrong option could be ruled out by counting.
const wellSeen = (blocks: readonly Block[]) => Math.min(...visibleShares(blocks)) >= 0.15;

const AXES: Block[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** A bent arm of cubes, like the shapes in mental rotation studies. */
function growArm(rng: () => number, n: number, flat: boolean): Block[] | null {
  const dirs = flat ? AXES.slice(0, 4) : AXES;
  const blocks: Block[] = [[0, 0, 0]];
  const seen = new Set(['0,0,0']);
  let dir = pick(rng, dirs);
  while (blocks.length < n) {
    const len = 1 + Math.floor(rng() * 2);
    for (let i = 0; i < len && blocks.length < n; i++) {
      const last = blocks[blocks.length - 1];
      const next: Block = [last[0] + dir[0], last[1] + dir[1], last[2] + dir[2]];
      const k = next.join(',');
      if (seen.has(k)) return null;
      seen.add(k);
      blocks.push(next);
    }
    const perpendicular = dirs.filter((d) => d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2] === 0);
    dir = pick(rng, perpendicular);
  }
  return blocks;
}

/** The same arm with its end cube moved somewhere else next to the shape. */
function nearShape(rng: () => number, blocks: Block[], flat: boolean): Block[] | null {
  const dirs = flat ? AXES.slice(0, 4) : AXES;
  const body = blocks.slice(0, -1);
  const set = new Set(body.map((b) => b.join(',')));
  const spots: Block[] = [];
  for (const b of body) {
    for (const d of dirs) {
      const s: Block = [b[0] + d[0], b[1] + d[1], b[2] + d[2]];
      if (!set.has(s.join(','))) spots.push(s);
    }
  }
  return spots.length ? [...body, pick(rng, spots)] : null;
}

export function generateRotation(rng: () => number, level: Level): { spec: RotationSpec; options: RotationOption[]; answer: number; template: string; b: number } {
  const flat = level <= 2;
  const sizes = { 1: [4, 5], 2: [5, 5], 3: [5, 6], 4: [6, 7], 5: [7, 8], 6: [8, 9] } as const;
  const bByLevel = { 1: -2, 2: -1.3, 3: -0.4, 4: 0.5, 5: 1.4, 6: 2.2 } as const;
  const group = flat ? FLAT_ROTATIONS : ROTATIONS;
  for (let attempt = 0; attempt < 3000; attempt++) {
    const n = pick(rng, sizes[level]);
    const arm = growArm(rng, n, flat);
    if (!arm) continue;
    if (!flat && isFlat(arm.map((b) => rotate(ROTATIONS[0], b)))) continue;
    // A shape equal to its own mirror image would make the mirror option right too.
    if (sameShape(mirror(arm), arm)) continue;
    const near = nearShape(rng, arm, flat);
    if (!near || sameShape(near, arm) || sameShape(near, mirror(arm))) continue;

    const turned = (blocks: Block[]) => {
      const view = Math.floor(rng() * group.length);
      return { blocks: normalize(blocks.map((b) => rotate(group[view], b))), view: ROTATIONS.indexOf(group[view]) };
    };
    const target = turned(arm);
    const right = turned(arm);
    if (keyOf(right.blocks) === keyOf(target.blocks)) continue;
    // Flat shapes stay face up: a 3D view of the target is always shown with z going up.
    if (!flat && (isFlat(target.blocks) || isFlat(right.blocks))) continue;
    const wrong = level >= 5 ? [turned(mirror(arm)), turned(near), turned(mirror(near))] : [turned(mirror(arm)), turned(mirror(arm)), turned(near)];
    const options = shuffle(rng, [right, ...wrong]);
    const keys = new Set(options.map((o) => keyOf(o.blocks)));
    if (keys.size !== 4) continue;
    if (!flat && [target, ...options].some((o) => !wellSeen(o.blocks))) continue;
    const answer = options.indexOf(right);
    if (solveRotation({ target: target.blocks, view: target.view }, options).join() !== String(answer)) continue;
    return {
      spec: { target: target.blocks, view: target.view },
      options,
      answer,
      template: `rotation-L${level}-${flat ? 'flat' : 'solid'}-n${n}`,
      b: bByLevel[level]
    };
  }
  throw new Error(`could not make a level ${level} rotation puzzle`);
}
