// Number grids: in every row the third number is made from the first two by the same rule. Three rows
// are complete, the fourth asks for its last number. Difficulty follows the rule: one operation is
// easiest, a product or a square mixed with a sum hardest.

import { pick, shuffle } from '../rng.ts';

export interface NumberGridSpec {
  /** Four rows of three; the last number is missing. */
  rows: (number | null)[][];
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;
/** The third number is product*a*b + square*a*a + p*a + q*b + k. */
interface Rule {
  product: 0 | 1;
  square: 0 | 1;
  p: number;
  q: number;
  k: number;
}

const apply = (r: Rule, a: number, b: number) => r.product * a * b + r.square * a * a + r.p * a + r.q * b + r.k;
const rule = (r: Partial<Rule>): Rule => ({ product: 0, square: 0, p: 0, q: 0, k: 0, ...r });

/** Every rule someone might reasonably see in a grid. */
const RULES: Rule[] = (() => {
  const out: Rule[] = [];
  const range = (n: number) => Array.from({ length: 2 * n + 1 }, (_, i) => i - n);
  for (const p of range(3)) for (const q of range(3)) for (const k of range(12)) out.push(rule({ p, q, k }));
  for (const p of range(2)) for (const q of range(2)) for (const k of range(5)) out.push(rule({ product: 1, p, q, k }), rule({ square: 1, p, q, k }));
  return out;
})();

function predictions(rows: (number | null)[][]): Set<number> {
  const full = rows.slice(0, 3) as number[][];
  const [a, b] = rows[3] as number[];
  const out = new Set(RULES.filter((r) => full.every(([x, y, z]) => apply(r, x, y) === z)).map((r) => apply(r, a, b)));
  // Someone may read down the last column instead.
  const [x, y, z] = full.map((r) => r[2]);
  if (y - x === z - y) out.add(z + z - y);
  return out;
}

export function solveNumberGrid(spec: NumberGridSpec, options: number[]): number[] {
  const fits = predictions(spec.rows);
  return options.map((o, i) => (fits.has(o) ? i : -1)).filter((i) => i >= 0);
}

const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

function ruleFor(rng: () => number, level: Level): { rule: Rule; name: string; b: number; max: number } {
  const k = pick(rng, [1, 2, 3, 4]) * pick(rng, [1, -1]);
  switch (level) {
    case 1:
      return { rule: rule({ p: 1, q: 1 }), name: 'sum', b: -2.1, max: 12 };
    case 2:
      return rng() < 0.5 ? { rule: rule({ p: 1, q: -1 }), name: 'difference', b: -1.5, max: 30 } : { rule: rule({ product: 1 }), name: 'product', b: -1.2, max: 9 };
    case 3:
      return rng() < 0.5 ? { rule: rule({ p: 1, q: 1, k }), name: 'sum-shift', b: -0.4, max: 15 } : { rule: rule({ p: 2, q: 1 }), name: 'double-sum', b: 0, max: 12 };
    case 4:
      return rng() < 0.5 ? { rule: rule({ product: 1, k }), name: 'product-shift', b: 0.7, max: 9 } : { rule: rule({ p: 2, q: -1 }), name: 'double-difference', b: 0.6, max: 15 };
    case 5:
      return rng() < 0.5 ? { rule: rule({ product: 1, q: pick(rng, [1, -1]) }), name: 'product-part', b: 1.5, max: 9 } : { rule: rule({ p: 3, q: -2 }), name: 'triple-difference', b: 1.7, max: 15 };
    case 6:
      return rng() < 0.5 ? { rule: rule({ square: 1, q: pick(rng, [1, -1]) }), name: 'square-part', b: 2.2, max: 9 } : { rule: rule({ product: 1, p: -1, q: -1 }), name: 'product-less-both', b: 2.5, max: 9 };
  }
}

export function generateNumberGrid(rng: () => number, level: Level): { spec: NumberGridSpec; options: number[]; answer: number; template: string; b: number } {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const made = ruleFor(rng, level);
    const pairs = Array.from({ length: 4 }, () => [int(rng, 2, made.max), int(rng, 2, made.max)]);
    if (new Set(pairs.flat()).size < 5 || pairs.some(([a, b]) => a === b)) continue;
    const rows = pairs.map(([a, b]) => [a, b, apply(made.rule, a, b)]);
    if (rows.some((r) => r[2] < 1 || r[2] > 120)) continue;
    const [a, b, right] = rows[3];
    const spec: NumberGridSpec = { rows: [...rows.slice(0, 3), [a, b, null]] };
    const fits = predictions(spec.rows);
    if (fits.size !== 1) continue;
    const near = shuffle(rng, [right + 1, right - 1, right + 2, right - 2, right + a, right - b, right + 10, a + b, a * b, Math.abs(a - b)]);
    const wrong = [...new Set(near)].filter((v) => v > 0 && v !== right).slice(0, 4);
    if (wrong.length < 4) continue;
    const options = shuffle(rng, [right, ...wrong]);
    return { spec, options, answer: options.indexOf(right), template: `numberGrid-${made.name}`, b: made.b };
  }
  throw new Error(`no number grid at level ${level}`);
}
