// Balance scales (the "figure weights" idea): a few scales in balance fix how much each shape weighs
// in circles, and the question asks how many circles balance a new set of shapes. Difficulty comes
// from how many unknown shapes there are and whether they can be read off one at a time.

import { pick, shuffle } from '../rng.ts';

export type Shape = 'circle' | 'square' | 'triangle' | 'star' | 'hexagon';
export interface Pan {
  left: Partial<Record<Shape, number>>;
  right: Partial<Record<Shape, number>>;
}
export interface BalanceSpec {
  given: Pan[];
  ask: Partial<Record<Shape, number>>;
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;
const UNKNOWN: Shape[] = ['square', 'triangle', 'star', 'hexagon'];

const weigh = (side: Partial<Record<Shape, number>>, w: Record<string, number>) =>
  Object.entries(side).reduce((sum, [shape, n]) => sum + (n ?? 0) * (shape === 'circle' ? 1 : w[shape]), 0);

/** The weight of every non-circle shape in circles, or null if the scales don't fix them all. */
export function solveWeights(given: Pan[]): Record<string, number> | null {
  const names = [...new Set(given.flatMap((p) => [...Object.keys(p.left), ...Object.keys(p.right)]).filter((s) => s !== 'circle'))];
  const rows = given.map((p) => {
    const row = names.map((s) => (p.left[s as Shape] ?? 0) - (p.right[s as Shape] ?? 0));
    row.push((p.right.circle ?? 0) - (p.left.circle ?? 0));
    return row;
  });
  const n = names.length;
  let rank = 0;
  for (let col = 0; col < n; col++) {
    const pivot = rows.findIndex((r, i) => i >= rank && Math.abs(r[col]) > 1e-9);
    if (pivot < 0) return null;
    [rows[rank], rows[pivot]] = [rows[pivot], rows[rank]];
    const p = rows[rank][col];
    rows[rank] = rows[rank].map((v) => v / p);
    for (let i = 0; i < rows.length; i++) {
      if (i === rank) continue;
      const f = rows[i][col];
      if (f !== 0) rows[i] = rows[i].map((v, j) => v - f * rows[rank][j]);
    }
    rank++;
  }
  // Left-over rows must read 0 = 0, or the scales contradict each other.
  for (let i = rank; i < rows.length; i++) if (Math.abs(rows[i][n]) > 1e-9) return null;
  const out: Record<string, number> = {};
  names.forEach((s, i) => (out[s] = Math.round(rows[i][n] * 1e6) / 1e6));
  return out;
}

export function solveBalance(spec: BalanceSpec, options: number[]): number[] {
  const w = solveWeights(spec.given);
  if (!w || Object.keys(spec.ask).some((s) => s !== 'circle' && w[s] === undefined)) return [];
  const value = weigh(spec.ask, w);
  return options.map((o, i) => (o === value ? i : -1)).filter((i) => i >= 0);
}

const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

/** A side made of known shapes (and circles) that weighs exactly `target`, kept small to draw. */
function sideWeighing(rng: () => number, target: number, shapes: Shape[], w: Record<string, number>): Partial<Record<Shape, number>> | null {
  for (let attempt = 0; attempt < 60; attempt++) {
    const side: Partial<Record<Shape, number>> = {};
    let left = target;
    for (const s of shuffle(rng, shapes)) {
      if (s === 'circle') continue;
      const max = Math.min(2, Math.floor(left / w[s]));
      const n = int(rng, 0, max);
      if (n > 0) {
        side[s] = n;
        left -= n * w[s];
      }
    }
    if (left > 6) continue;
    if (left > 0) side.circle = left;
    if (Object.keys(side).length > 0) return side;
  }
  return null;
}

type Made = { spec: BalanceSpec; options: number[]; answer: number; template: string; b: number };

/** Three shapes that only ever appear in pairs, so no weight can be read off a single scale. */
function generateTangled(rng: () => number): Made {
  for (let attempt = 0; attempt < 3000; attempt++) {
    const names = shuffle(rng, UNKNOWN).slice(0, 3);
    const w: Record<string, number> = {};
    shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3).forEach((v, i) => (w[names[i]] = v));
    const pairs = [[0, 1], [1, 2], [0, 2]].map(([i, j]) => [names[i], names[j]]);
    const counts = pairs.map(() => [1, pick(rng, [1, 1, 2])]);
    const given: Pan[] = pairs.map(([s, t], i) => ({ left: { [s]: counts[i][0], [t]: counts[i][1] }, right: { circle: counts[i][0] * w[s] + counts[i][1] * w[t] } }));
    if (given.some((p) => p.right.circle! > 15)) continue;
    const solved = solveWeights(given);
    if (!solved || names.some((s) => solved[s] !== w[s])) continue;
    const [x, y] = shuffle(rng, names);
    const ask: Partial<Record<Shape, number>> = rng() < 0.5 ? { [x]: 1 } : { [x]: 2, [y]: 1 };
    if (given.some((p) => Object.entries(ask).every(([s, n]) => p.left[s as Shape] === n) && Object.keys(ask).length === 2)) continue;
    const right = weigh(ask, w);
    const wrong = shuffle(rng, [right + 1, right - 1, right + 2, right - 2, right + 3]).filter((v) => v > 0).slice(0, 4);
    if (wrong.length < 4) continue;
    const options = shuffle(rng, [right, ...wrong]);
    const asked = Object.keys(ask).length;
    return { spec: { given, ask }, options, answer: options.indexOf(right), template: `balance-tangled-a${asked}`, b: asked === 1 ? 2.1 : 2.5 };
  }
  throw new Error('could not make a tangled balance puzzle');
}

export function generateBalance(
  rng: () => number,
  level: Level
): { spec: BalanceSpec; options: number[]; answer: number; template: string; b: number } {
  if (level === 6) return generateTangled(rng);
  const unknowns = level === 1 ? 1 : level <= 3 ? 2 : level === 4 ? 3 : 4;
  const chain = level <= 2;
  for (let attempt = 0; attempt < 3000; attempt++) {
    const names = UNKNOWN.slice(0, unknowns);
    const values = shuffle(rng, [2, 3, 4, 5, 6, 7, 8, 9]).slice(0, unknowns);
    const w: Record<string, number> = {};
    names.forEach((s, i) => (w[s] = values[i]));
    const given: Pan[] = [];
    let failed = false;
    names.forEach((s, i) => {
      if (failed) return;
      const known: Shape[] = ['circle', ...names.slice(0, i)];
      if (chain || i === 0) {
        const right = sideWeighing(rng, w[s], known, w);
        if (!right) failed = true;
        else given.push({ left: { [s]: 1 }, right });
      } else {
        // Two shapes on one side, so the new weight has to be worked out from a sum.
        const partner = pick(rng, names.slice(0, i));
        const left: Partial<Record<Shape, number>> = { [s]: 1, [partner]: 1 };
        const target = w[s] + w[partner];
        const right = sideWeighing(rng, target, ['circle', ...names.slice(0, i).filter((x) => x !== partner)], w);
        if (!right) failed = true;
        else given.push({ left, right });
      }
    });
    if (failed) continue;
    const solved = solveWeights(given);
    if (!solved || names.some((s) => solved[s] !== w[s])) continue;
    const ask: Partial<Record<Shape, number>> = {};
    const askShapes = shuffle(rng, names).slice(0, Math.min(names.length, level >= 4 ? 2 : 1));
    for (const s of askShapes) ask[s] = int(rng, 1, level === 1 ? 3 : 2);
    if (given.some((p) => JSON.stringify(p.left) === JSON.stringify(ask))) continue;
    const answerValue = weigh(ask, w);
    const itemCount = Object.values(ask).reduce((a, n) => a + (n ?? 0), 0);
    const candidates = shuffle(rng, [answerValue + 1, answerValue - 1, answerValue + 2, answerValue - 2, answerValue + 3, itemCount, answerValue * 2]);
    const distractors: number[] = [];
    for (const v of candidates) if (v > 0 && v !== answerValue && !distractors.includes(v)) distractors.push(v);
    const options = shuffle(rng, [answerValue, ...distractors.slice(0, 4)]);
    const b = Math.min(2.5, -2.2 + 0.9 * (unknowns - 1) + (chain ? 0 : 0.6) + (askShapes.length > 1 ? 0.4 : 0));
    return {
      spec: { given, ask },
      options,
      answer: options.indexOf(answerValue),
      template: `balance-u${unknowns}-${chain ? 'chain' : 'sum'}-a${askShapes.length}`,
      b: Math.round(b * 100) / 100
    };
  }
  throw new Error(`could not make a level ${level} balance puzzle`);
}
