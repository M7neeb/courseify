// Exact numbers. A school answer is 1/3 or 2√5, not 0.3333, and 0.1 + 0.2 has to be 0.3.

export interface Frac {
  n: bigint;
  /** Always above zero, and shortened against n. */
  d: bigint;
}

export type Lang = 'de' | 'en';

const abs = (x: bigint) => (x < 0n ? -x : x);
export function gcd(a: bigint, b: bigint): bigint {
  [a, b] = [abs(a), abs(b)];
  while (b) [a, b] = [b, a % b];
  return a;
}

export function frac(n: bigint | number, d: bigint | number = 1n): Frac {
  let [a, b] = [BigInt(n), BigInt(d)];
  if (b === 0n) throw new RangeError('division by zero');
  if (b < 0n) [a, b] = [-a, -b];
  const g = gcd(a, b) || 1n;
  return { n: a / g, d: b / g };
}

export const ZERO = frac(0);
export const ONE = frac(1);
export const add = (a: Frac, b: Frac): Frac => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Frac, b: Frac): Frac => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Frac, b: Frac): Frac => frac(a.n * b.n, a.d * b.d);
export const div = (a: Frac, b: Frac): Frac => frac(a.n * b.d, a.d * b.n);
export const neg = (a: Frac): Frac => ({ n: -a.n, d: a.d });
export const sign = (a: Frac): number => (a.n > 0n ? 1 : a.n < 0n ? -1 : 0);
export const isZero = (a: Frac): boolean => a.n === 0n;
export const isOne = (a: Frac): boolean => a.n === 1n && a.d === 1n;
export const same = (a: Frac, b: Frac): boolean => a.n === b.n && a.d === b.d;
export const toNumber = (a: Frac): number => Number(a.n) / Number(a.d);

/** "3", "-0,25", "1/3", "1.5/2". Null when it is no number, or more than any task has. */
export function readFrac(text: string): Frac | null {
  const parts = text.replace(/[−–]/g, '-').replace(/\s+/g, '').split('/');
  if (parts.length > 2) return null;
  const read = parts.map((p) => {
    const m = /^([+-]?)(\d{0,12})(?:[.,](\d{1,9}))?$/.exec(p);
    if (!m || (!m[2] && !m[3])) return null;
    const after = m[3] ?? '';
    const n = BigInt(`${m[2]}${after}` || '0');
    return frac(m[1] === '-' ? -n : n, 10n ** BigInt(after.length));
  });
  const [a, b] = read;
  if (!a || (read.length === 2 && (!b || isZero(b)))) return null;
  return b ? div(a, b) : a;
}

/** The decimals of a number that ends after at most three of them, else null. */
function ending(a: Frac): string | null {
  for (let i = 0; i <= 3; i++) {
    const p = 10n ** BigInt(i);
    if ((a.n * p) % a.d !== 0n) continue;
    const s = abs((a.n * p) / a.d).toString().padStart(i + 1, '0');
    return `${a.n < 0n ? '-' : ''}${i === 0 ? s : `${s.slice(0, -i)}.${s.slice(-i)}`}`;
  }
  return null;
}

const comma = (s: string, lang: Lang) => (lang === 'de' ? s.replace('.', '{,}') : s);

/** As TeX: a decimal where it ends soon, else a fraction. */
export function tex(a: Frac, lang: Lang): string {
  const dec = ending(a);
  if (dec !== null) return comma(dec, lang);
  return `${a.n < 0n ? '-' : ''}\\frac{${abs(a.n)}}{${a.d}}`;
}

/** With brackets around a minus, for behind a sign or a dot. */
export const texIn = (a: Frac, lang: Lang): string => (a.n < 0n ? `(${tex(a, lang)})` : tex(a, lang));

/** For a line of text. */
export function text(a: Frac, lang: Lang): string {
  const dec = ending(a);
  return dec !== null ? (lang === 'de' ? dec.replace('.', ',') : dec) : `${a.n}/${a.d}`;
}

/** A rounded number as TeX, with as many decimals as say something. */
export function about(v: number, lang: Lang, places = 3): string {
  if (!Number.isFinite(v)) return '\\infty';
  const shown = Number(v.toFixed(places));
  // Something tiny is not nothing.
  if (shown === 0 && v !== 0) return comma(v.toPrecision(3).replace(/e([+-]?)0*(\d+)$/, (_, s, e) => ` \\cdot 10^{${s === '-' ? '-' : ''}${e}}`), lang);
  return comma(String(shown === 0 ? 0 : shown), lang);
}

/** A whole number as s² · r with nothing square left in r. */
export function outOfRoot(n: bigint): { s: bigint; r: bigint } {
  let [s, r] = [1n, n];
  for (let f = 2n; f * f <= r && f < 100_000n; f++) while (r % (f * f) === 0n) [s, r] = [s * f, r / (f * f)];
  // What is left can still be the square of something large.
  const w = BigInt(Math.round(Math.sqrt(Number(r))));
  return w > 1n && w * w === r ? { s: s * w, r: 1n } : { s, r };
}

/** √a as factor · √r, both exact. */
export function root(a: Frac): { factor: Frac; r: bigint } {
  if (a.n < 0n) throw new RangeError('negative');
  if (a.n === 0n) return { factor: ZERO, r: 1n };
  const { s, r } = outOfRoot(a.n * a.d);
  return { factor: frac(s, a.d), r };
}
