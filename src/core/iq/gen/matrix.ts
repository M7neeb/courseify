// Pattern grids (3x3, last cell missing) and odd-one-out figures.
//
// Grids use the row rules from Carpenter, Just & Shell (1990): a value constant in each row, a
// progression along the row, or three values distributed over the rows. Difficulty grows with the
// number of rules and the number of shapes per cell (Zorowitz et al. 2023 measured about 10% lower
// accuracy for each extra rule or element). The eight options are built as every combination of
// three attribute changes (the I-RAVEN idea), so no option sits in the middle of the others and the
// answer can't be picked from the options alone.

import { pick, sample, shuffle } from '../rng.ts';

export type ShapeKind = 'circle' | 'square' | 'triangle' | 'diamond' | 'hexagon' | 'star';
export type Fill = 'none' | 'muted' | 'ink';

export interface Shape {
  kind: ShapeKind;
  fill: Fill;
  size: 1 | 2 | 3;
  pos: number;
  rot: 0 | 45 | 90 | 135;
}

export interface Cell {
  shapes: Shape[];
}

export interface GridSpec {
  cells: (Cell | null)[];
}

type Level = 1 | 2 | 3 | 4 | 5;
type Attr = 'kind' | 'fill' | 'size' | 'rot';
type RuleType = 'rowConstant' | 'progression' | 'distribution';

const KINDS: ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'hexagon', 'star'];
const FILLS: Fill[] = ['none', 'muted', 'ink'];
const SIZES: Shape['size'][] = [1, 2, 3];
const ROTS: Shape['rot'][] = [0, 45, 90, 135];
const DOMAIN: Record<Attr, readonly (string | number)[]> = { kind: KINDS, fill: FILLS, size: SIZES, rot: ROTS };
const ATTRS: Attr[] = ['kind', 'fill', 'size', 'rot'];
/** Rotation only shows on shapes without a matching symmetry at 45-degree steps. */
const TURNABLE: ShapeKind[] = ['triangle', 'star'];

const SYMMETRY: Record<ShapeKind, number> = { circle: 1, square: 90, diamond: 90, triangle: 120, hexagon: 60, star: 72 };

/** What a shape looks like, so two shapes that render the same compare equal. */
function look(s: Shape): string {
  if (s.kind === 'circle') return `circle/${s.fill}/${s.size}/${s.pos}`;
  // A diamond is a square turned by 45 degrees.
  const kind = s.kind === 'diamond' ? 'square' : s.kind;
  const rot = s.kind === 'diamond' ? s.rot + 45 : s.rot;
  return `${kind}/${s.fill}/${s.size}/${s.pos}/${rot % SYMMETRY[s.kind]}`;
}

export function sameCell(a: Cell, b: Cell): boolean {
  if (a.shapes.length !== b.shapes.length) return false;
  return a.shapes.every((s, i) => look(s) === look(b.shapes[i]));
}

/** How many attributes differ between two cells (shape by shape). */
export function cellDistance(a: Cell, b: Cell): number {
  let d = 0;
  for (let i = 0; i < Math.max(a.shapes.length, b.shapes.length); i++) {
    const x = a.shapes[i];
    const y = b.shapes[i];
    if (!x || !y) {
      d += ATTRS.length;
      continue;
    }
    for (const attr of ATTRS) if (x[attr] !== y[attr]) d++;
  }
  return d;
}

function idx(attr: Attr, value: string | number): number {
  return DOMAIN[attr].indexOf(value);
}

// ---------- grids ----------

interface Plan {
  rules: number;
  elements: number;
}

function planFor(rng: () => number, level: Level): Plan {
  switch (level) {
    case 1:
      return { rules: 1, elements: 1 };
    case 2:
      return { rules: 2, elements: 1 };
    case 3:
      return { rules: 2, elements: 2 };
    case 4:
      return { rules: 3, elements: rng() < 0.5 ? 2 : 3 };
    case 5:
      return { rules: rng() < 0.5 ? 4 : 5, elements: 3 };
  }
}

function gridB(rules: number, elements: number, usesDistribution: boolean): number {
  const b = -2.4 + 0.8 * (rules - 1) + 0.6 * (elements - 1) + (usesDistribution ? 0.4 : 0);
  return Math.round(Math.min(2.5, Math.max(-2.5, b)) * 100) / 100;
}

/** Value indices for one attribute over the 9 cells, row by row. */
function ruleValues(rng: () => number, attr: Attr, type: RuleType): number[] {
  const size = DOMAIN[attr].length;
  if (type === 'progression') {
    const step = rng() < 0.5 ? 1 : -1;
    const out: number[] = [];
    for (let r = 0; r < 3; r++) {
      const starts = Array.from({ length: size }, (_, i) => i).filter((s) => s + 2 * step >= 0 && s + 2 * step < size);
      const start = pick(rng, starts);
      out.push(start, start + step, start + 2 * step);
    }
    return out;
  }
  const three = sample(rng, Array.from({ length: size }, (_, i) => i), 3);
  if (type === 'rowConstant') return [0, 0, 0, 1, 1, 1, 2, 2, 2].map((r) => three[r]);
  // Each row a shift of the same three values: a Latin square.
  const dir = rng() < 0.5 ? 1 : 2;
  const out: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out.push(three[(c + r * dir) % 3]);
  return out;
}

function ruleTypesFor(attr: Attr): RuleType[] {
  if (attr === 'kind') return ['rowConstant', 'distribution'];
  if (attr === 'rot') return ['progression', 'distribution'];
  return ['rowConstant', 'progression', 'distribution'];
}

export function generateGrid(
  rng: () => number,
  level: Level
): { spec: GridSpec; options: Cell[]; answer: number; template: string; b: number } {
  for (let attempt = 0; attempt < 500; attempt++) {
    const made = tryGrid(rng, level);
    if (made && sameList(solveGrid(made.spec, made.options), [made.answer])) return made;
  }
  throw new Error(`could not make a level ${level} grid`);
}

function sameList(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function tryGrid(rng: () => number, level: Level) {
  const { rules, elements } = planFor(rng, level);
  // Pick which attribute of which shape follows a rule. Rotation needs a fixed, turnable kind.
  const slots: { attr: Attr; slot: number }[] = [];
  for (let s = 0; s < elements; s++) for (const attr of ATTRS) slots.push({ attr, slot: s });
  const chosen: { attr: Attr; slot: number }[] = [];
  for (const cand of shuffle(rng, slots)) {
    if (chosen.length === rules) break;
    if (cand.attr === 'rot' && chosen.some((c) => c.slot === cand.slot && c.attr === 'kind')) continue;
    if (cand.attr === 'kind' && chosen.some((c) => c.slot === cand.slot && c.attr === 'rot')) continue;
    chosen.push(cand);
  }
  if (chosen.length < rules) return null;

  const base: Shape[] = [];
  for (let s = 0; s < elements; s++) {
    const turns = chosen.some((c) => c.slot === s && c.attr === 'rot');
    base.push({
      kind: turns ? pick(rng, TURNABLE) : pick(rng, KINDS),
      fill: pick(rng, FILLS),
      size: elements === 3 ? pick(rng, [1, 2] as const) : pick(rng, SIZES),
      pos: s,
      rot: 0
    });
  }

  const types: RuleType[] = [];
  const cells: Cell[] = Array.from({ length: 9 }, () => ({ shapes: base.map((b) => ({ ...b })) }));
  for (const { attr, slot } of chosen) {
    const type = pick(rng, ruleTypesFor(attr));
    types.push(type);
    const values = ruleValues(rng, attr, type);
    values.forEach((v, i) => {
      (cells[i].shapes[slot] as unknown as Record<Attr, string | number>)[attr] = DOMAIN[attr][v];
    });
  }
  // Three shapes in one cell must stay small enough to fit.
  if (elements === 3 && cells.some((c) => c.shapes.some((s) => s.size === 3))) return null;
  // Rows must not repeat a picture, or the rule is hard to see.
  for (let r = 0; r < 3; r++) {
    const row = cells.slice(r * 3, r * 3 + 3);
    if (sameCell(row[0], row[1]) && sameCell(row[1], row[2]) && types.every((t) => t !== 'rowConstant')) return null;
  }

  const answerCell = cells[8];
  const options = buildOptions(rng, answerCell, chosen);
  if (!options) return null;
  const answer = options.findIndex((o) => sameCell(o, answerCell));
  const template = `grid-r${rules}-e${elements}-${chosen.map((c, i) => `${c.attr}${types[i][0]}`).sort().join('')}`;
  return {
    spec: { cells: [...cells.slice(0, 8), null] },
    options,
    answer,
    template,
    b: gridB(rules, elements, types.includes('distribution'))
  };
}

/** Eight options: every combination of three attribute changes to the answer. */
function buildOptions(rng: () => number, answer: Cell, ruled: { attr: Attr; slot: number }[]): Cell[] | null {
  const all: { attr: Attr; slot: number }[] = [];
  for (let s = 0; s < answer.shapes.length; s++) for (const attr of ATTRS) all.push({ attr, slot: s });
  const usable = (c: { attr: Attr; slot: number }) => c.attr !== 'rot' || TURNABLE.includes(answer.shapes[c.slot].kind);
  const preferred = shuffle(rng, ruled.filter(usable));
  const rest = shuffle(rng, all.filter((c) => usable(c) && !ruled.some((r) => r.attr === c.attr && r.slot === c.slot)));
  const axes = [...preferred, ...rest].slice(0, 3);
  if (axes.length < 3) return null;
  const alternatives = axes.map(({ attr, slot }) => {
    const current = idx(attr, answer.shapes[slot][attr]);
    const others = DOMAIN[attr].filter((_, i) => i !== current);
    return pick(rng, others);
  });
  const out: Cell[] = [];
  for (let mask = 0; mask < 8; mask++) {
    const cell: Cell = { shapes: answer.shapes.map((s) => ({ ...s })) };
    axes.forEach(({ attr, slot }, i) => {
      if (mask & (1 << i)) (cell.shapes[slot] as unknown as Record<Attr, string | number>)[attr] = alternatives[i];
    });
    out.push(cell);
  }
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (sameCell(out[i], out[j])) return null;
  return shuffle(rng, out);
}

/** The values each attribute could take in the missing cell, judged from rows and from columns. */
function predict(grid: number[][]): Set<number> {
  const out = new Set<number>();
  const tryLines = (g: number[][]) => {
    const [r0, r1, r2] = g;
    const allSame = (r: number[]) => r[0] === r[1] && r[1] === r[2];
    if (allSame(r0) && allSame(r1) && r2[0] === r2[1]) out.add(r2[0]);
    const d = r0[1] - r0[0];
    if (r0[2] - r0[1] === d && r1[1] - r1[0] === d && r1[2] - r1[1] === d && r2[1] - r2[0] === d) out.add(r2[1] + d);
    const set0 = new Set(r0);
    const set1 = new Set(r1);
    if (set0.size === 3 && set1.size === 3 && [...set0].every((v) => set1.has(v)) && r2[0] !== r2[1] && set0.has(r2[0]) && set0.has(r2[1])) {
      for (const v of set0) if (v !== r2[0] && v !== r2[1]) out.add(v);
    }
  };
  tryLines(grid);
  tryLines([0, 1, 2].map((c) => grid.map((row) => row[c])));
  return out;
}

export function solveGrid(spec: GridSpec, options: Cell[]): number[] {
  const known = spec.cells.slice(0, 8) as Cell[];
  const slots = known[0].shapes.length;
  const allowed: Set<number>[][] = [];
  for (let s = 0; s < slots; s++) {
    allowed.push(
      ATTRS.map((attr) => {
        const v = known.map((c) => idx(attr, c.shapes[s][attr]));
        return predict([v.slice(0, 3), v.slice(3, 6), [v[6], v[7], -99]]);
      })
    );
  }
  const fits: number[] = [];
  options.forEach((o, i) => {
    if (o.shapes.length !== slots) return;
    const ok = o.shapes.every((shape, s) => ATTRS.every((attr, a) => allowed[s][a].has(idx(attr, shape[attr]))));
    if (ok) fits.push(i);
  });
  return fits;
}

// ---------- odd one out ----------

/** Every property a figure has: each shape's attributes, plus whether two shapes match. */
function features(c: Cell): Record<string, string | number | boolean> {
  const f: Record<string, string | number | boolean> = {};
  c.shapes.forEach((s, i) => {
    for (const attr of ATTRS) f[`${i}.${attr}`] = attr === 'rot' && !TURNABLE.includes(s.kind) ? 0 : s[attr];
  });
  for (let i = 0; i < c.shapes.length; i++) {
    for (let j = i + 1; j < c.shapes.length; j++) {
      for (const attr of ['kind', 'fill', 'size'] as const) f[`${i}=${j}.${attr}`] = c.shapes[i][attr] === c.shapes[j][attr];
    }
  }
  return f;
}

export function solveOdd(figures: Cell[]): number[] {
  const fs = figures.map(features);
  const odd = new Set<number>();
  for (const key of Object.keys(fs[0])) {
    for (let i = 0; i < figures.length; i++) {
      const others = fs.filter((_, j) => j !== i).map((f) => f[key]);
      if (others.every((v) => v === others[0]) && fs[i][key] !== others[0]) odd.add(i);
    }
  }
  return [...odd].sort((a, b) => a - b);
}

export function generateOdd(
  rng: () => number,
  level: Level
): { spec: { figures: Cell[] }; options: number[]; answer: number; template: string; b: number } {
  const relational = level >= 4;
  const elements = relational ? 2 : 1;
  const varying = level === 1 ? 1 : level === 2 ? 2 : 3;
  const bByLevel = { 1: -2, 2: -1.2, 3: -0.4, 4: 0.6, 5: 1.4 } as const;
  for (let attempt = 0; attempt < 2000; attempt++) {
    const rule = pick(rng, ['kind', 'fill', 'size'] as const);
    const figures: Cell[] = [];
    const answer = Math.floor(rng() * 5);
    const free = shuffle(rng, (['kind', 'fill', 'size'] as const).filter((a) => a !== rule)).slice(0, Math.min(varying, 2));
    const shared = { kind: pick(rng, KINDS), fill: pick(rng, FILLS), size: pick(rng, SIZES) };
    for (let i = 0; i < 5; i++) {
      const shapes: Shape[] = [];
      for (let s = 0; s < elements; s++) {
        const shape: Shape = { ...shared, pos: s, rot: 0 };
        for (const a of free) (shape as unknown as Record<string, string | number>)[a] = pick(rng, DOMAIN[a]);
        if (level === 5) shape.rot = pick(rng, ROTS);
        shapes.push(shape);
      }
      if (relational) {
        // Four figures have two shapes that match in the rule attribute; the odd one doesn't.
        const values = DOMAIN[rule];
        const v = pick(rng, values);
        shapes[0] = { ...shapes[0], [rule]: v };
        shapes[1] = { ...shapes[1], [rule]: i === answer ? pick(rng, values.filter((x) => x !== v)) : v };
      } else if (i === answer) {
        (shapes[0] as unknown as Record<string, string | number>)[rule] = pick(rng, DOMAIN[rule].filter((x) => x !== shared[rule]));
      }
      figures.push({ shapes });
    }
    let distinct = true;
    for (let i = 0; i < 5 && distinct; i++) for (let j = i + 1; j < 5; j++) if (sameCell(figures[i], figures[j])) distinct = false;
    if (!distinct) continue;
    if (!sameList(solveOdd(figures), [answer])) continue;
    return {
      spec: { figures },
      options: [0, 1, 2, 3, 4],
      answer,
      template: `odd-L${level}-${rule}${relational ? '-match' : ''}`,
      b: bByLevel[level]
    };
  }
  throw new Error(`could not make a level ${level} odd-one-out`);
}
