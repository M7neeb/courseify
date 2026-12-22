// Line overlays: a 3x3 grid where the third cell of each row is made from the first two. The four
// ways to combine them are the figure addition/subtraction and "distribution of two values" rules
// from Carpenter, Just & Shell (1990). At the top level the result is also given a quarter turn.

import { pick, sample, shuffle } from '../rng.ts';

/** Which of the eight strokes a cell shows, one bit each: four sides, two diagonals, two middle lines. */
export type Strokes = number;
export type Combine = 'add' | 'take' | 'shared' | 'cancel';
type Rule = { combine: Combine; turned: boolean };

export interface OverlaySpec {
  cells: (Strokes | null)[];
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;

const COMBINE: Record<Combine, (a: Strokes, b: Strokes) => Strokes> = {
  add: (a, b) => a | b,
  take: (a, b) => a & ~b,
  shared: (a, b) => a & b,
  cancel: (a, b) => a ^ b
};
const RULES = Object.keys(COMBINE) as Combine[];
const STROKES = [0, 1, 2, 3, 4, 5, 6, 7];
const B: Record<Level, number> = { 1: -0.8, 2: -0.2, 3: 0.5, 4: 1, 5: 1.6, 6: 2.4 };

/** Where each stroke lands after a quarter turn clockwise. */
const TURN = [1, 2, 3, 0, 5, 4, 7, 6];
const turn = (s: Strokes): Strokes => STROKES.reduce((out, k) => (s & (1 << k) ? out | (1 << TURN[k]) : out), 0);
const apply = ({ combine, turned }: Rule, a: Strokes, b: Strokes) => (turned ? turn(COMBINE[combine](a, b)) : COMBINE[combine](a, b));

const count = (s: Strokes) => STROKES.filter((k) => s & (1 << k)).length;
const some = (rng: () => number, n: number): Strokes => sample(rng, STROKES, n).reduce((s, k) => s | (1 << k), 0);

function combineFor(rng: () => number, level: Level): Combine {
  if (level === 6) return pick(rng, ['add', 'shared', 'cancel']);
  if (level <= 2) return 'add';
  if (level === 3) return 'take';
  return level === 4 ? pick(rng, ['shared', 'cancel']) : 'cancel';
}

/** What the missing cell can be: every rule that explains the full rows, or the full columns. */
export function solveOverlay(spec: OverlaySpec, options: Strokes[]): number[] {
  const c = spec.cells as Strokes[];
  const fits = new Set<Strokes>();
  for (const at of [(r: number, k: number) => c[r * 3 + k], (r: number, k: number) => c[k * 3 + r]]) {
    for (const combine of RULES) {
      for (const turned of [false, true]) {
        const rule = { combine, turned };
        if ([0, 1].every((r) => apply(rule, at(r, 0), at(r, 1)) === at(r, 2))) fits.add(apply(rule, at(2, 0), at(2, 1)));
      }
    }
  }
  return options.map((o, i) => (fits.has(o) ? i : -1)).filter((i) => i >= 0);
}

function row(rng: () => number, rule: Rule, level: Level): Strokes[] | null {
  const a = some(rng, level === 5 ? 4 : pick(rng, [2, 3]));
  const b = some(rng, level === 5 ? pick(rng, [3, 4]) : pick(rng, [2, 3]));
  const out = apply(rule, a, b);
  const both = count(a & b);
  // A shared stroke is what tells the rules apart. The easiest puzzles have none.
  if (level === 1 ? both !== 0 : both === 0) return null;
  if (level === 5 && both < 2) return null;
  if (rule.turned && turn(out) === out) return null;
  if (count(out) < 1 || count(out) > 6 || out === a || out === b) return null;
  return [a, b, out];
}

export function generateOverlay(rng: () => number, level: Level): { spec: OverlaySpec; options: Strokes[]; answer: number; template: string; b: number } {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const rule: Rule = { combine: combineFor(rng, level), turned: level === 6 };
    const rows = [row(rng, rule, level), row(rng, rule, level), row(rng, rule, level)];
    if (rows.some((r) => !r)) continue;
    const cells = rows.flat() as Strokes[];
    if (new Set(cells).size < 8) continue;
    const [a, b, right] = cells.slice(6);
    const spec: OverlaySpec = { cells: [...cells.slice(0, 8), null] };
    // Wrong answers: the other three rules, the cells themselves, and near misses by one stroke.
    const wrong = new Set<Strokes>([...(rule.turned ? RULES.map((r) => turn(COMBINE[r](a, b))) : []), ...RULES.map((r) => COMBINE[r](a, b)), b & ~a]);
    for (const k of shuffle(rng, STROKES)) wrong.add(right ^ (1 << k));
    wrong.delete(right);
    wrong.delete(0);
    const list = [...wrong].slice(0, 7);
    if (list.length < 7) continue;
    const options = shuffle(rng, [right, ...list]);
    const answer = options.indexOf(right);
    const solved = solveOverlay(spec, options);
    if (solved.length !== 1 || solved[0] !== answer) continue;
    return { spec, options, answer, template: `overlay-L${level}-${rule.combine}`, b: B[level] };
  }
  throw new Error(`no overlay puzzle at level ${level}`);
}
