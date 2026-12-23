// The pocket calculator: what is typed as it would be on paper, its value, and the same as a fraction.

import { compile, parse } from '../expr.ts';
import { nodeTex } from '../formulas/formula.ts';
import { showNumber } from '../formulas/units.ts';

export interface Sum {
  value: number;
  /** What was typed, as TeX. */
  tex: string;
}

const TURNED = /\b(a?(?:sin|cos|tan))\b(?!d)/g;

/** A line with "7,5", "20 %" and "2 · 10^3", or null while it is not finished. `last` is what Ans stands for. */
export function calculate(line: string, { degrees, last, lang }: { degrees: boolean; last: number; lang: string }): Sum | null {
  const src = line
    // In German a comma is the decimal sign; nothing here takes two values.
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(^|[^\d]),(\d)/g, '$10.$2')
    .replace(/(\d+(?:\.\d+)?|\))\s*%/g, '($1/100)')
    .replace(/\(\)\/100\)/g, ')/100');
  // Two commas in one number are a slip, not a product.
  if (!src.trim() || /[.,]\d*[.,]/.test(line)) return null;
  try {
    const text = degrees ? src.replace(TURNED, '$1d') : src;
    const value = compile(text, ['Ans'])({ Ans: last });
    const tex = nodeTex(parse(text, ['Ans']), () => '\\text{Ans}', lang === 'de');
    return Number.isNaN(value) ? null : { value, tex };
  } catch {
    return null;
  }
}

/** 0.1 + 0.2 is 0.3 and tan 45° is 1: what the last digits of a computer add is taken off. */
export const tidy = (v: number): number => (Math.abs(v) < 1e-14 ? 0 : Number(v.toPrecision(13)));

/** The value as people write it. */
export function valueText(v: number, lang: string): string {
  if (!Number.isFinite(v)) return '';
  const x = tidy(v);
  const size = Math.abs(x);
  if (size !== 0 && (size >= 1e12 || size < 1e-6)) return showNumber(x, lang);
  return x.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { maximumSignificantDigits: 11, useGrouping: false });
}

/** The fraction a value is, when it is one with a denominator somebody would write; else null. */
export function asFraction(v: number): { n: number; d: number } | null {
  const x = Math.abs(v);
  if (!Number.isFinite(x) || Number.isInteger(tidy(x)) || x > 1e7) return null;
  let [a, b, c, d] = [0, 1, 1, 0];
  let r = x;
  for (let i = 0; i < 24; i++) {
    const w = Math.floor(r + 1e-10);
    [a, c] = [c, w * c + a];
    [b, d] = [d, w * d + b];
    if (d > 5000) return null;
    if (Math.abs(c / d - x) < 1e-11 * Math.max(1, x)) return { n: v < 0 ? -c : c, d };
    if (r - w < 1e-12) return null;
    r = 1 / (r - w);
  }
  return null;
}
