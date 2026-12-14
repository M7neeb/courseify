// The outline of a board arrow, in board units (a square is 1 wide, a1's corner at 0,8 for White).
// Shaft and head are one closed shape, so a see-through arrow has no darker spot where they meet.
// A knight jump bends once: the long leg first, then the short one.

export interface Cell {
  col: number;
  row: number;
}

/** Sizes in squares. */
export const ARROW = { shaft: 0.22, head: 0.56, headLength: 0.42, start: 0.25, tipPast: 0.1 };

type P = [number, number];

const fmt = (n: number) => +n.toFixed(4);

export function arrowOutline(from: Cell, to: Cell): string {
  const dc = to.col - from.col;
  const dr = to.row - from.row;
  if (dc === 0 && dr === 0) return '';
  const a: P = [from.col + 0.5, from.row + 0.5];
  const b: P = [to.col + 0.5, to.row + 0.5];
  const knight = (Math.abs(dc) === 1 && Math.abs(dr) === 2) || (Math.abs(dc) === 2 && Math.abs(dr) === 1);
  const line: P[] = knight ? [a, Math.abs(dr) === 2 ? [a[0], b[1]] : [b[0], a[1]], b] : [a, b];

  const unit = (p: P, q: P): P => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  };
  // Start a little out from the centre of the first square; the tip goes a little past the last centre.
  const d0 = unit(line[0], line[1]);
  line[0] = [line[0][0] + d0[0] * ARROW.start, line[0][1] + d0[1] * ARROW.start];
  const n = line.length - 1;
  const dn = unit(line[n - 1], line[n]);
  const tip: P = [line[n][0] + dn[0] * ARROW.tipPast, line[n][1] + dn[1] * ARROW.tipPast];
  const base: P = [tip[0] - dn[0] * ARROW.headLength, tip[1] - dn[1] * ARROW.headLength];
  line[n] = base;

  const w = ARROW.shaft / 2;
  const left: P[] = [];
  const right: P[] = [];
  for (let i = 0; i <= n; i++) {
    const dIn = i > 0 ? unit(line[i - 1], line[i]) : null;
    const dOut = i < n ? unit(line[i], line[i + 1]) : null;
    // Left-hand normal of a direction (x, y) is (y, -x) on a board whose y grows downwards.
    const nIn: P | null = dIn && [dIn[1], -dIn[0]];
    const nOut: P | null = dOut && [dOut[1], -dOut[0]];
    let off: P;
    if (nIn && nOut) off = [nIn[0] + nOut[0], nIn[1] + nOut[1]]; // a right-angle bend: the corner point
    else off = (nIn ?? nOut)!;
    left.push([line[i][0] + off[0] * w, line[i][1] + off[1] * w]);
    right.push([line[i][0] - off[0] * w, line[i][1] - off[1] * w]);
  }
  const h = ARROW.head / 2;
  const nn: P = [dn[1], -dn[0]];
  const headLeft: P = [base[0] + nn[0] * h, base[1] + nn[1] * h];
  const headRight: P = [base[0] - nn[0] * h, base[1] - nn[1] * h];
  const ring = [...left, headLeft, tip, headRight, ...right.reverse()];
  return 'M' + ring.map((p) => `${fmt(p[0])} ${fmt(p[1])}`).join(' L') + ' Z';
}
