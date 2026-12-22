// Short rounds that train working memory and mental arithmetic.

import type { Level, Rng } from './drills.ts';

const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));

// ---------- n-back ----------

export const NBACK_TRIES = 20;
export const NBACK_TARGETS = 6;
export const NBACK_STEP_MS = 2500;
export const NBACK_LIT_MS = 700;
/** From here on the next step up is worth a try. */
export const NBACK_PASS = 80;

/** The places on a 3 by 3 board, one after the other. Matches are planned, the rest never match by chance. */
export function nbackPlaces(rng: Rng, n: number): number[] {
  const open = Array.from({ length: NBACK_TRIES }, (_, i) => i + n);
  const targets = new Set<number>();
  while (targets.size < NBACK_TARGETS) targets.add(open.splice(int(rng, 0, open.length - 1), 1)[0]!);
  const places: number[] = [];
  for (let i = 0; i < NBACK_TRIES + n; i++) {
    const back = places[i - n];
    if (targets.has(i)) places.push(back!);
    else {
      const free = Array.from({ length: 9 }, (_, p) => p).filter((p) => p !== back);
      places.push(free[int(rng, 0, free.length - 1)]!);
    }
  }
  return places;
}

export interface NbackResult {
  targets: number;
  found: number;
  wrong: number;
  percent: number;
}

export function nbackResult(places: readonly number[], n: number, taps: ReadonlySet<number>): NbackResult {
  const hit = (i: number) => i >= n && places[i - n] === places[i];
  const targets = places.filter((_, i) => hit(i)).length;
  const found = [...taps].filter(hit).length;
  const wrong = taps.size - found;
  return { targets, found, wrong, percent: Math.round((100 * Math.max(0, found - wrong)) / targets) };
}

// ---------- Mental arithmetic ----------

export const SPRINT_MS = 60_000;

export interface Sum {
  text: string;
  answer: number;
}

export function sprintSum(rng: Rng, level: Level): Sum {
  const kind = int(rng, 0, 3);
  if (level === 1) {
    if (kind === 0) return plus(int(rng, 3, 49), int(rng, 3, 49));
    if (kind === 1) return minus(int(rng, 12, 60), int(rng, 3, 12));
    if (kind === 2) return times(int(rng, 2, 10), int(rng, 2, 10));
    return over(int(rng, 2, 10), int(rng, 2, 10));
  }
  if (level === 2) {
    if (kind === 0) return plus(int(rng, 25, 199), int(rng, 25, 199));
    if (kind === 1) return minus(int(rng, 101, 200), int(rng, 13, 99));
    if (kind === 2) return times(int(rng, 12, 29), int(rng, 3, 9));
    return over(int(rng, 3, 12), int(rng, 11, 25));
  }
  if (kind === 0) return minus(int(rng, 501, 999), int(rng, 125, 499));
  if (kind === 1) return times(int(rng, 23, 98), int(rng, 6, 12));
  if (kind === 2) {
    const n = int(rng, 11, 35);
    return { text: `${n}²`, answer: n * n };
  }
  const percent = 5 * int(rng, 1, 19);
  const whole = 20 * int(rng, 2, 30);
  return { text: `${percent} % of ${whole}`, answer: (percent * whole) / 100 };
}

const plus = (a: number, b: number): Sum => ({ text: `${a} + ${b}`, answer: a + b });
const minus = (a: number, b: number): Sum => ({ text: `${a} − ${b}`, answer: a - b });
const times = (a: number, b: number): Sum => ({ text: `${a} × ${b}`, answer: a * b });
const over = (divisor: number, answer: number): Sum => ({ text: `${divisor * answer} : ${divisor}`, answer });
