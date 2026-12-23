// What every tool gives back: the result, and the way there as steps a teacher would accept.

import type { Lang } from './fraction.ts';

export interface Table {
  head: string[];
  rows: string[][];
  /** The column that holds the answer. */
  mark?: number;
}

export interface Step {
  say: string;
  /** Lines of TeX. */
  tex?: string[];
  /** Lines of plain digits: bits, addresses, written sums. */
  mono?: string[];
  table?: Table;
}

export interface Way {
  /** Lines of TeX. */
  result: string[];
  /** A result that is words or digits instead of TeX. */
  words?: string[];
  steps: Step[];
  /** To be drawn next to it. */
  graph?: { functions: { expr: string; label: string }[]; points: [number, number][]; x: [number, number]; y: [number, number] };
}

export interface Wrong {
  /** The field it is about. */
  field: string;
  why: string;
}

export type Answer = Way | Wrong;
export const isWay = (a: Answer): a is Way => 'steps' in a;

export interface Field {
  id: string;
  label: { de: string; en: string };
  start: string;
  kind?: 'number' | 'text' | 'choice';
  options?: { id: string; de: string; en: string }[];
  /** May stay empty. */
  optional?: boolean;
  hint?: string;
  /** The keyboard of a phone, and what it lacks: a tap puts it in, '±' turns the sign. */
  mode?: 'decimal' | 'text';
  keys?: string[];
}

export type ToolShelf = 'maths' | 'it' | 'electric';

export interface Tool {
  id: string;
  /** What stands for it in the list. */
  sign: string;
  shelf: ToolShelf;
  de: string;
  en: string;
  about: { de: string; en: string };
  /** Other words people look for, in both languages. */
  words: string;
  fields: Field[];
  /** The fields as they stand on the page: names of fields, and TeX between them. */
  rows: (string | { tex: string })[][];
  solve(values: Record<string, string>, lang: Lang): Answer;
}

export const pick = (lang: Lang, de: string, en: string): string => (lang === 'de' ? de : en);

/** The part of the axes that shows these points with some room, and the origin when it is near. */
export function windowFor(points: [number, number][]): { x: [number, number]; y: [number, number] } {
  const range = (vs: number[]): [number, number] => {
    let [lo, hi] = [Math.min(0, ...vs), Math.max(0, ...vs)];
    const room = Math.max((hi - lo) * 0.35, 2);
    [lo, hi] = [lo - room, hi + room];
    return [Math.floor(lo), Math.ceil(hi)];
  };
  const ok = points.filter((p) => p.every(Number.isFinite));
  return { x: range(ok.map((p) => p[0])), y: range(ok.map((p) => p[1])) };
}
