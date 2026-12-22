// Cube nets: which cube can be folded from this flat net? Each face carries a mark that only looks
// right one way up, so the wrong options can differ by a single turned mark at the hardest levels.
// The net is folded with the printed side outward.

import { pick, shuffle } from '../rng.ts';
import { ROTATIONS, rotate, type Block } from './rotation.ts';

export const MARKS = ['arrow', 'flag', 'dot', 'half', 'corner', 'bar'] as const;
export type Mark = (typeof MARKS)[number];
export type Turn = 0 | 90 | 180 | 270;

export interface NetFace {
  at: [number, number];
  mark: Mark;
  turn: Turn;
}
export interface Face {
  mark: Mark;
  turn: Turn;
}
export interface CubeView {
  top: Face;
  front: Face;
  right: Face;
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;
interface Folded {
  normal: Block;
  up: Block;
  mark: Mark;
}

const add = (a: Block, b: Block): Block => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Block, k: number): Block => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Block, b: Block) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const neg = (a: Block): Block => scale(a, -1);
const same = (a: Block, b: Block) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** The mark's "up" in net coordinates (x right, y down) after turning it clockwise. */
function upOnPaper(turn: Turn): [number, number] {
  return turn === 0 ? [0, -1] : turn === 90 ? [1, 0] : turn === 180 ? [0, 1] : [-1, 0];
}

/** Each face's outward normal and the direction its mark points, or null if the net doesn't fold. */
export function foldNet(net: NetFace[]): Folded[] | null {
  const at = new Map(net.map((f, i) => [f.at.join(','), i]));
  // r: where the paper's "right" points on the cube; d: where the paper's "down" points.
  const frames: ({ n: Block; r: Block; d: Block } | undefined)[] = new Array(net.length);
  frames[0] = { n: [0, 0, 1], r: [1, 0, 0], d: [0, -1, 0] };
  const queue = [0];
  while (queue.length) {
    const i = queue.shift()!;
    const { n, r, d } = frames[i]!;
    const [row, col] = net[i].at;
    // Neighbours fold away from the viewer, so the printed side ends up outside.
    const moves: [number, number, { n: Block; r: Block; d: Block }][] = [
      [row, col + 1, { n: r, r: neg(n), d }],
      [row, col - 1, { n: neg(r), r: n, d }],
      [row + 1, col, { n: d, r, d: neg(n) }],
      [row - 1, col, { n: neg(d), r, d: n }]
    ];
    for (const [rr, cc, frame] of moves) {
      const j = at.get(`${rr},${cc}`);
      if (j === undefined || frames[j]) continue;
      frames[j] = frame;
      queue.push(j);
    }
  }
  if (frames.some((f) => !f)) return null;
  const normals = new Set(frames.map((f) => f!.n.join(',')));
  if (normals.size !== 6) return null;
  return net.map((face, i) => {
    const { n, r, d } = frames[i]!;
    const [x, y] = upOnPaper(face.turn);
    return { normal: n, up: add(scale(r, x), scale(d, y)), mark: face.mark };
  });
}

// How each visible face is drawn: its screen right and screen down on the cube.
const SIDES = {
  top: { n: [0, 0, 1] as Block, R: [1, 0, 0] as Block, D: [0, -1, 0] as Block },
  front: { n: [0, -1, 0] as Block, R: [1, 0, 0] as Block, D: [0, 0, -1] as Block },
  right: { n: [1, 0, 0] as Block, R: [0, 1, 0] as Block, D: [0, 0, -1] as Block }
};

function turnOf(up: Block, R: Block, D: Block): Turn {
  const x = dot(up, R);
  const y = dot(up, D);
  if (y === -1) return 0;
  if (x === 1) return 90;
  if (y === 1) return 180;
  return 270;
}

function viewAfter(folded: Folded[], m: number[][]): CubeView {
  const turned = folded.map((f) => ({ normal: rotate(m, f.normal), up: rotate(m, f.up), mark: f.mark }));
  const read = (side: keyof typeof SIDES): Face => {
    const { n, R, D } = SIDES[side];
    const f = turned.find((t) => same(t.normal, n))!;
    return { mark: f.mark, turn: turnOf(f.up, R, D) };
  };
  return { top: read('top'), front: read('front'), right: read('right') };
}

const viewKey = (v: CubeView) => [v.top, v.front, v.right].map((f) => `${f.mark}${f.turn}`).join('|');

export function solveCubeNet(net: NetFace[], options: CubeView[]): number[] {
  const folded = foldNet(net);
  if (!folded) return [];
  const possible = new Set(ROTATIONS.map((m) => viewKey(viewAfter(folded, m))));
  return options.map((o, i) => (possible.has(viewKey(o)) ? i : -1)).filter((i) => i >= 0);
}

function randomNet(rng: () => number): [number, number][] {
  for (;;) {
    const cells: [number, number][] = [[0, 0]];
    const set = new Set(['0,0']);
    while (cells.length < 6) {
      const [r, c] = pick(rng, cells);
      const [dr, dc] = pick(rng, [[0, 1], [0, -1], [1, 0], [-1, 0]] as const);
      const k = `${r + dr},${c + dc}`;
      if (set.has(k)) continue;
      set.add(k);
      cells.push([r + dr, c + dc]);
    }
    const probe = cells.map((at, i) => ({ at, mark: MARKS[i], turn: 0 as Turn }));
    if (foldNet(probe)) return cells;
  }
}

const TURNS: Turn[] = [0, 90, 180, 270];
const SIDE_NAMES = ['top', 'front', 'right'] as const;

export function generateCubeNet(rng: () => number, level: Level): { spec: { net: NetFace[] }; options: CubeView[]; answer: number; template: string; b: number } {
  const kinds: Record<Level, ('replace' | 'swap' | 'turn')[]> = {
    1: ['replace'],
    2: ['replace', 'swap'],
    3: ['swap', 'turn'],
    4: ['turn', 'turn', 'swap'],
    5: ['turn'],
    6: ['turn']
  };
  const bByLevel = { 1: -1.6, 2: -0.9, 3: -0.1, 4: 0.7, 5: 1.5, 6: 2.3 } as const;
  for (let attempt = 0; attempt < 500; attempt++) {
    const marks = shuffle(rng, MARKS);
    const net: NetFace[] = randomNet(rng).map((at, i) => ({ at, mark: marks[i], turn: pick(rng, TURNS) }));
    const folded = foldNet(net)!;
    const possible = new Set(ROTATIONS.map((m) => viewKey(viewAfter(folded, m))));
    const right = viewAfter(folded, pick(rng, ROTATIONS));
    const wrong: CubeView[] = [];
    const used = new Set([viewKey(right)]);
    for (let tries = 0; tries < 200 && wrong.length < 3; tries++) {
      const v: CubeView = { top: { ...right.top }, front: { ...right.front }, right: { ...right.right } };
      const kind = pick(rng, kinds[level]);
      const side = pick(rng, SIDE_NAMES);
      if (kind === 'turn') {
        v[side].turn = pick(rng, TURNS.filter((t) => t !== v[side].turn));
      } else if (kind === 'swap') {
        const other = pick(rng, SIDE_NAMES.filter((s) => s !== side));
        [v[side], v[other]] = [v[other], v[side]];
      } else {
        const shown = new Set([v.top.mark, v.front.mark, v.right.mark]);
        v[side] = { mark: pick(rng, MARKS.filter((m) => !shown.has(m))), turn: pick(rng, TURNS) };
      }
      const k = viewKey(v);
      if (possible.has(k) || used.has(k)) continue;
      used.add(k);
      wrong.push(v);
    }
    if (level === 6) {
      // Two faces, one in two positions and one in three, in every mix: no option is most like the rest.
      const [s1, s2] = shuffle(rng, SIDE_NAMES);
      const other = (side: (typeof SIDE_NAMES)[number]) => shuffle(rng, TURNS.filter((t) => t !== right[side].turn));
      const [a] = other(s1);
      const [b, c] = other(s2);
      wrong.length = 0;
      for (const t1 of [right[s1].turn, a]) {
        for (const t2 of [right[s2].turn, b, c]) {
          const v: CubeView = { ...right, [s1]: { ...right[s1], turn: t1 }, [s2]: { ...right[s2], turn: t2 } };
          if (viewKey(v) !== viewKey(right) && !possible.has(viewKey(v))) wrong.push(v);
        }
      }
      if (wrong.length < 5) continue;
    }
    if (wrong.length < 3) continue;
    const options = shuffle(rng, [right, ...wrong]);
    const answer = options.indexOf(right);
    const minR = Math.min(...net.map((f) => f.at[0]));
    const minC = Math.min(...net.map((f) => f.at[1]));
    const shape = net.map((f) => `${f.at[0] - minR}${f.at[1] - minC}`).sort().join('');
    return {
      spec: { net: net.map((f) => ({ ...f, at: [f.at[0] - minR, f.at[1] - minC] as [number, number] })) },
      options,
      answer,
      template: `cubeNet-L${level}-${shape}`,
      b: bByLevel[level]
    };
  }
  throw new Error(`could not make a level ${level} cube net`);
}
