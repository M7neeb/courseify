// Paper folding: a square sheet is folded one to three times, punched, and opened again. The holes
// lie on a 4x4 raster, so a sheet of holes is a 16-bit mask (bit = row * 4 + column).

import { pick, sample, shuffle } from '../rng.ts';

/** The direction the paper moves: 'left' brings the right half over onto the left. */
export type Fold = 'left' | 'right' | 'up' | 'down';
export type Holes = number;

export interface FoldSpec {
  folds: Fold[];
  /** Punched spots on the folded sheet, as raster squares. */
  punch: number[];
}

/** The part of the sheet still showing: columns x0 to x1, rows y0 to y1 (ends not included). */
export interface Sheet {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

type Level = 1 | 2 | 3 | 4 | 5;
const FOLDS: Fold[] = ['left', 'right', 'up', 'down'];
const SHAPE: Record<Level, { folds: number; holes: number; b: number }> = {
  1: { folds: 1, holes: 1, b: -1.2 },
  2: { folds: 1, holes: 2, b: -0.5 },
  3: { folds: 2, holes: 1, b: 0.2 },
  4: { folds: 2, holes: 2, b: 0.9 },
  5: { folds: 3, holes: 1, b: 1.6 }
};

function foldOnce(s: Sheet, f: Fold): { sheet: Sheet; line: number } {
  const mx = (s.x0 + s.x1) / 2;
  const my = (s.y0 + s.y1) / 2;
  if (f === 'left') return { sheet: { ...s, x1: mx }, line: mx };
  if (f === 'right') return { sheet: { ...s, x0: mx }, line: mx };
  if (f === 'up') return { sheet: { ...s, y1: my }, line: my };
  return { sheet: { ...s, y0: my }, line: my };
}

const across = (f: Fold) => f === 'left' || f === 'right';

/** The sheet after each fold. */
export function sheetsAfter(folds: readonly Fold[]): Sheet[] {
  const out: Sheet[] = [];
  let s: Sheet = { x0: 0, x1: 4, y0: 0, y1: 4 };
  for (const f of folds) out.push((s = foldOnce(s, f).sheet));
  return out;
}

/** The holes in the opened sheet: every fold undone, last one first, mirrors the holes over its line. */
export function unfold(spec: FoldSpec): Holes {
  const lines: number[] = [];
  let s: Sheet = { x0: 0, x1: 4, y0: 0, y1: 4 };
  for (const f of spec.folds) {
    const next = foldOnce(s, f);
    lines.push(next.line);
    s = next.sheet;
  }
  let spots = spec.punch.map((c) => [c % 4, Math.floor(c / 4)]);
  for (let i = spec.folds.length - 1; i >= 0; i--) {
    const mirror = across(spec.folds[i]) ? ([x, y]: number[]) => [2 * lines[i] - 1 - x, y] : ([x, y]: number[]) => [x, 2 * lines[i] - 1 - y];
    spots = [...spots, ...spots.map(mirror)];
  }
  return spots.reduce((m, [x, y]) => m | (1 << (y * 4 + x)), 0);
}

export function solveFold(spec: FoldSpec, options: Holes[]): number[] {
  const right = unfold(spec);
  return options.map((o, i) => (o === right ? i : -1)).filter((i) => i >= 0);
}

const holeCount = (m: Holes) => m.toString(2).replaceAll('0', '').length;

export function generateFold(rng: () => number, level: Level): { spec: FoldSpec; options: Holes[]; answer: number; template: string; b: number } {
  const shape = SHAPE[level];
  for (let attempt = 0; attempt < 5000; attempt++) {
    const folds: Fold[] = [];
    let s: Sheet = { x0: 0, x1: 4, y0: 0, y1: 4 };
    while (folds.length < shape.folds) {
      const f = pick(rng, FOLDS);
      if ((across(f) ? s.x1 - s.x0 : s.y1 - s.y0) < 2) continue;
      folds.push(f);
      s = foldOnce(s, f).sheet;
    }
    const spots: number[] = [];
    for (let y = s.y0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++) spots.push(y * 4 + x);
    if (spots.length <= shape.holes && level !== 5) continue;
    const spec: FoldSpec = { folds, punch: sample(rng, spots, shape.holes).sort((a, b) => a - b) };
    const right = unfold(spec);
    const holes = holeCount(right);
    // Wrong answers: one fold forgotten, a different punch, or a sheet with one hole out of place.
    const wrong = new Set<Holes>();
    for (let i = 0; i < folds.length; i++) wrong.add(unfold({ folds: folds.filter((_, k) => k !== i), punch: spec.punch }));
    const near: Holes[] = [];
    for (const other of shuffle(rng, spots)) near.push(unfold({ folds, punch: [...new Set([...spec.punch.slice(1), other])] }));
    const flips = folds.map((_, i) => folds.map((f, k) => (k === i ? pick(rng, FOLDS.filter((g) => across(g) !== across(f))) : f)));
    for (const f of flips) near.push(unfold({ folds: f, punch: spec.punch }));
    for (let k = 0; k < 12; k++) {
      const on = STEPS.filter((c) => right & (1 << c));
      const off = STEPS.filter((c) => !(right & (1 << c)));
      if (off.length) near.push((right & ~(1 << pick(rng, on))) | (1 << pick(rng, off)));
    }
    // Most wrong sheets have the right number of holes, so counting alone doesn't settle it.
    for (const m of near) if (m !== right && wrong.size < 5 && holeCount(m) === holes) wrong.add(m);
    wrong.delete(right);
    if (wrong.size !== 5) continue;
    const options = shuffle(rng, [right, ...wrong]);
    return { spec, options, answer: options.indexOf(right), template: `fold-L${level}-${folds.join('-')}`, b: shape.b };
  }
  throw new Error(`no folding puzzle at level ${level}`);
}

const STEPS = Array.from({ length: 16 }, (_, i) => i);
