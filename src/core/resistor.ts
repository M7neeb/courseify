// Resistor colour codes (IEC 60062): four bands with two digits or five with three, then the
// multiplier and the tolerance.

import type { Level } from './drills.ts';

export const COLORS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white', 'gold', 'silver'] as const;
export type Band = (typeof COLORS)[number];

const DIGITS = COLORS.slice(0, 10);
const EXPONENT: Partial<Record<Band, number>> = { black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, violet: 7, grey: 8, white: 9, gold: -1, silver: -2 };
const TOLERANCE: Partial<Record<Band, number>> = { brown: 1, red: 2, green: 0.5, blue: 0.25, violet: 0.1, gold: 5, silver: 10 };

/** The colours that make sense at a place. */
export function allowedColors(count: number, place: number): readonly Band[] {
  if (place === count - 1) return COLORS.filter((c) => c in TOLERANCE);
  if (place === count - 2) return COLORS;
  return DIGITS;
}

export const digitOf = (c: Band): number => DIGITS.indexOf(c);
export const toleranceOf = (c: Band): number | undefined => TOLERANCE[c];

/** Rounds away what binary fractions add: 22 times 0.1 is 2.2. */
const clean = (n: number) => Number(n.toPrecision(6));

export function valueLines(bands: readonly Band[]): { digits: string; factor: number } {
  return { digits: bands.slice(0, -2).map(digitOf).join(''), factor: clean(10 ** EXPONENT[bands[bands.length - 2]!]!) };
}

export function readBands(bands: readonly Band[]): { ohms: number; tolerance: number } | null {
  if (bands.length !== 4 && bands.length !== 5) return null;
  if (!bands.every((b, i) => allowedColors(bands.length, i).includes(b))) return null;
  const { digits, factor } = valueLines(bands);
  return { ohms: clean(Number(digits) * factor), tolerance: TOLERANCE[bands[bands.length - 1]!]! };
}

export function bandsFor(ohms: number, tolerance: number, count: 4 | 5): Band[] | null {
  const places = count - 2;
  const tol = COLORS.find((c) => TOLERANCE[c] === tolerance);
  for (const [color, exp] of Object.entries(EXPONENT) as [Band, number][]) {
    const digits = clean(ohms / 10 ** exp);
    if (!tol || !Number.isInteger(digits) || String(digits).length !== places) continue;
    return [...[...String(digits)].map((d) => DIGITS[Number(d)]!), color, tol];
  }
  return null;
}

export interface ResistorTask {
  bands: Band[];
  ohms: number;
  tolerance: number;
}

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
/** The 1 % series, three digits each. */
const E96 = Array.from({ length: 96 }, (_, i) => Math.round(100 * 10 ** (i / 96)));

/** Level 1: four bands to read. Level 2: five bands. Level 3: a value to turn into four or five bands. */
export function resistorTask(rng: () => number, level: Level): ResistorTask {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
  const five = level === 2 || (level === 3 && rng() < 0.5);
  const digits = pick(five ? E96 : E12);
  const exp = Math.floor(rng() * 5) - (level > 1 && rng() < 0.2 ? 1 : 0);
  const tolerance = five ? pick([1, 2]) : pick([5, 5, 10]);
  const ohms = clean(digits * 10 ** exp);
  return { bands: bandsFor(ohms, tolerance, five ? 5 : 4)!, ohms, tolerance };
}

export function ohmsText(ohms: number, lang: string): string {
  const [n, unit] = ohms >= 1e6 ? [ohms / 1e6, 'MΩ'] : ohms >= 1000 ? [ohms / 1000, 'kΩ'] : [ohms, 'Ω'];
  const text = String(clean(n));
  return `${lang === 'de' ? text.replace('.', ',') : text} ${unit}`;
}

/** Reads "4.7k", "4k7", "4,7 kΩ", "4700 Ohm" and "4R7". Null when it can't be read. */
export function parseOhms(input: string, lang: string): number | null {
  const text = input.replace(/\s+/g, '').replace(/(ohms?|ω|Ω)$/i, '');
  const scale: Record<string, number> = { '': 1, R: 1, r: 1, k: 1e3, K: 1e3, M: 1e6 };
  const inside = /^(\d+)([RrkKM])(\d+)$/.exec(text);
  if (inside) return clean(Number(`${inside[1]}.${inside[3]}`) * scale[inside[2]!]!);
  const m = /^(\d+(?:[.,]\d+)?)([RrkKM]?)$/.exec(text);
  if (!m) return null;
  // Three digits after the other language's decimal mark are a thousands group: 4.700 in German.
  const group = lang === 'de' ? /^\d{1,3}\.\d{3}$/ : /^\d{1,3},\d{3}$/;
  const number = m[2] === '' && group.test(m[1]!) && !m[1]!.startsWith('0') ? m[1]!.replace(/[.,]/, '') : m[1]!.replace(',', '.');
  return clean(Number(number) * scale[m[2]!]!);
}
