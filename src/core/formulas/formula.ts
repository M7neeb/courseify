// A formula with every way to rearrange it. Each way is written once as plain text ("U / R"); what
// is shown and what is calculated both come from it, so they cannot differ.

import { compile, evaluate, parse, type Node } from '../expr.ts';
import { showNumber, unitIn, unitsOf, type UnitGroup } from './units.ts';

export type FormulaShelf = 'electric' | 'it' | 'maths' | 'physics' | 'business';

export interface Quantity {
  /** Its sign as TeX. */
  tex: string;
  de: string;
  en: string;
  unit: UnitGroup;
  /** A usual value, filled in at the start (gravity, copper). */
  start?: number;
}

export interface Formula {
  id: string;
  shelf: FormulaShelf;
  de: string;
  en: string;
  vars: Record<string, Quantity>;
  /** For each quantity what it equals; the first is the formula as it is taught. Two when it has two solutions. */
  is: Record<string, string | readonly string[]>;
  /** What to watch out for. */
  note?: { de: string; en: string };
  /** Other words people look for, in both languages. */
  words?: string;
  drill?: string;
}

export const mainOf = (f: Formula): string => Object.keys(f.is)[0]!;
export const waysOf = (f: Formula, name: string): readonly string[] => {
  const way = f.is[name];
  return way === undefined ? [] : typeof way === 'string' ? [way] : way;
};

// ---------- as TeX ----------

const FN_TEX: Record<string, string> = { sind: '\\sin', cosd: '\\cos', tand: '\\tan', asind: '\\arcsin', acosd: '\\arccos', atand: '\\arctan', ln: '\\ln', log: '\\lg', log2: '\\log_2', sin: '\\sin', cos: '\\cos', tan: '\\tan' };
const RANK = { '+': 1, '-': 1, '*': 2, '/': 3, '^': 4 } as const;
const rank = (n: Node): number => (n.t === 'bin' ? RANK[n.op] : n.t === 'neg' ? 1 : 5);

/** `name` writes a quantity: its sign, or its value when numbers are put in. */
export function nodeTex(n: Node, name: (v: string, inPower: boolean) => string, comma: boolean): string {
  const go = (x: Node) => nodeTex(x, name, comma);
  const wrap = (x: Node, least: number) => (rank(x) < least ? `\\left(${go(x)}\\right)` : go(x));
  switch (n.t) {
    case 'num':
      return n.name === 'pi' ? '\\pi' : comma ? String(n.v).replace('.', '{,}') : String(n.v);
    case 'var':
      return name(n.n, false);
    case 'neg':
      return `-${wrap(n.a, 2)}`;
    case 'fn':
      return n.n === 'sqrt' ? `\\sqrt{${go(n.a)}}` : n.n === 'abs' ? `\\left|${go(n.a)}\\right|` : `${FN_TEX[n.n] ?? n.n}\\left(${go(n.a)}\\right)`;
    case 'bin':
      // The minus stands in front of a fraction, not in it.
      if (n.op === '/' && n.a.t === 'neg') return `-\\frac{${go(n.a.a)}}{${go(n.b)}}`;
      if (n.op === '/') return `\\frac{${go(n.a)}}{${go(n.b)}}`;
      if (n.op === '^') return `${n.a.t === 'var' ? name(n.a.n, true) : n.a.t === 'num' ? go(n.a) : `\\left(${go(n.a)}\\right)`}^{${go(n.b)}}`;
      if (n.op === '*') return `${wrap(n.a, 2)} \\cdot ${wrap(n.b, 2)}`;
      return `${go(n.a)} ${n.op} ${wrap(n.b, n.op === '-' ? 2 : 1)}`;
  }
}

export function wayTex(f: Formula, way: string, lang: string): string {
  return nodeTex(parse(way, Object.keys(f.vars)), (v) => f.vars[v]!.tex, lang === 'de');
}

/** Two ways that differ in one sign, written as one with a plus-minus. */
function bothTex(a: string, b: string): string | null {
  const at = [...a].findIndex((c, i) => c !== b[i]);
  return a.length === b.length && a[at] === '+' && b[at] === '-' && a.slice(at + 1) === b.slice(at + 1) ? `${a.slice(0, at)}\\pm${a.slice(at + 1)}` : null;
}

/** "I = U / R" as TeX; both signs of a root in one line. */
export function formulaTex(f: Formula, name: string, lang: string): string {
  const sign = f.vars[name]!.tex;
  const [one, two] = waysOf(f, name).map((w) => wayTex(f, w, lang));
  const both = two === undefined ? null : bothTex(one!, two);
  if (both) return `${sign}_{1,2} = ${both}`;
  return waysOf(f, name).map((w, i, all) => `${sign}${all.length > 1 ? `_{${i + 1}}` : ''} = ${wayTex(f, w, lang)}`).join(' \\qquad ');
}

const UNIT_TEX: [RegExp, string][] = [[/Ω/g, '\\Omega '], [/µ/g, '\\mu '], [/·/g, '\\cdot '], [/²/g, '^2'], [/³/g, '^3'], [/°/g, '^{\\circ}'], [/%/g, '\\,\\%'], [/€/g, '\\text{€}']];
export const unitTex = (id: string): string => (id === '' ? '' : id === '°' ? '^{\\circ}' : `\\,\\mathrm{${UNIT_TEX.reduce((s, [from, to]) => s.replace(from, to), id)}}`);
export const numberTex = (text: string): string => text.replace(',', '{,}').replace(/ · 10\^(-?\d+)/, ' \\cdot 10^{$1}');
const valueTex = (q: Quantity, value: number, lang: string, unit = unitsOf(q.unit)[0]!.id) => `${numberTex(showNumber(value, lang, q.unit === '€'))}${unitTex(unit)}`;

// ---------- calculating ----------

/** What was typed as a number: "4,7", "4.7", "2*10^-3", "1/3". Null when it is none. */
export function readTyped(text: string): number | null {
  const clean = text.trim().replace(/(\d),(?=\d)/g, '$1.').replace(/(\d)\s+(?=\d)/g, '$1');
  if (!clean) return null;
  const value = evaluate(clean);
  return Number.isFinite(value) ? value : null;
}

/** The solutions for one quantity in the units the formula counts in; empty when there is none. */
export function solve(f: Formula, name: string, values: Record<string, number>): number[] {
  const out: number[] = [];
  for (const way of waysOf(f, name)) {
    const value = compile(way, Object.keys(f.vars))(values);
    // Noise of floating point numbers next to a root.
    if (Number.isFinite(value) && !out.some((x) => Math.abs(x - value) <= 1e-9 * Math.max(1, Math.abs(x)))) out.push(value);
  }
  return out;
}

export interface Typed {
  value: number;
  unit: string;
}

/** The written way to the result, line by line, as it is asked for in a test. */
export function workingTex(f: Formula, name: string, typed: Record<string, Typed>, lang: string): { given: string[]; formula: string; put: string[]; result: string[] } {
  const q = f.vars[name]!;
  const values: Record<string, number> = {};
  const given: string[] = [];
  for (const [v, x] of Object.entries(typed)) {
    const it = f.vars[v]!;
    const own = unitsOf(it.unit)[0]!.id;
    const unit = unitIn(it.unit, x.unit);
    values[v] = x.value * unit.f;
    given.push(`${it.tex} = ${valueTex(it, x.value, lang, unit.id)}${unit.id === own ? '' : ` = ${valueTex(it, values[v]!, lang)}`}`);
  }
  const put = (way: string) =>
    nodeTex(parse(way, Object.keys(f.vars)), (v, inPower) => {
      const tex = valueTex(f.vars[v]!, values[v]!, lang);
      return inPower || values[v]! < 0 ? `\\left(${tex}\\right)` : tex;
    }, lang === 'de');
  const many = waysOf(f, name).length > 1;
  const found = solve(f, name, values);
  return {
    given,
    formula: formulaTex(f, name, lang),
    put: waysOf(f, name).map((w, i) => `${q.tex}${many ? `_{${i + 1}}` : ''} = ${put(w)}`),
    result: found.map((x, i) => `${q.tex}${found.length > 1 ? `_{${i + 1}}` : ''} = ${valueTex(q, x, lang)}`)
  };
}
