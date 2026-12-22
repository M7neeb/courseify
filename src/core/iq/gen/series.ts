// Number and letter series: six terms are shown, the next one is asked. Difficulty follows the rule
// family: one constant step is easiest, two alternating operations and sums of earlier terms hardest
// (the item features explained 77% of difficulty in Frontiers in Psychology 2019, 10:884).

import { pick, shuffle } from '../rng.ts';

type Level = 1 | 2 | 3 | 4 | 5 | 6;
type Op = { kind: '+' | '*'; k: number };

const SHOWN = 6;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const apply = (op: Op, x: number) => (op.kind === '+' ? x + op.k : x * op.k);

function opsBetween(x: number, y: number): Op[] {
  const out: Op[] = [{ kind: '+', k: y - x }];
  if (x !== 0 && y % x === 0) out.push({ kind: '*', k: y / x });
  return out;
}

function constantDiffs(t: number[], order: number): number | null {
  let d = t;
  for (let i = 0; i < order; i++) d = d.slice(1).map((v, j) => v - d[j]);
  if (d.length < 2 || !d.every((v) => v === d[0])) return null;
  // Rebuild the next term from the bottom of the difference table.
  const table: number[][] = [t];
  for (let i = 0; i < order; i++) {
    const prev = table[i];
    table.push(prev.slice(1).map((v, j) => v - prev[j]));
  }
  let next = d[0];
  for (let i = order - 1; i >= 0; i--) next = table[i][table[i].length - 1] + next;
  return next;
}

/** Every value a sensible rule would put next. */
function predictions(t: number[]): Set<number> {
  const out = new Set<number>();
  for (const order of [1, 2, 3]) {
    const next = constantDiffs(t, order);
    if (next !== null) out.add(next);
  }
  // x -> r*x + c, which covers doubling and "double and add one".
  if (t[1] - t[0] !== 0) {
    const r = (t[2] - t[1]) / (t[1] - t[0]);
    const c = t[1] - r * t[0];
    if (Number.isInteger(r) && t.every((v, i) => i === 0 || v === r * t[i - 1] + c)) out.add(r * t[t.length - 1] + c);
  }
  // Two interleaved series with their own constant steps.
  const evens = t.filter((_, i) => i % 2 === 0);
  const odds = t.filter((_, i) => i % 2 === 1);
  const nextHalf = t.length % 2 === 0 ? evens : odds;
  const otherHalf = t.length % 2 === 0 ? odds : evens;
  const step = nextHalf[1] - nextHalf[0];
  if (nextHalf.every((v, i) => i === 0 || v - nextHalf[i - 1] === step) && otherHalf.every((v, i) => i < 2 || v - otherHalf[i - 1] === otherHalf[1] - otherHalf[0])) {
    out.add(nextHalf[nextHalf.length - 1] + step);
  }
  // Two operations taking turns.
  for (const a of opsBetween(t[0], t[1])) {
    for (const b of opsBetween(t[1], t[2])) {
      const ops = [a, b];
      if (t.every((v, i) => i === 0 || v === apply(ops[(i - 1) % 2], t[i - 1]))) out.add(apply(ops[(t.length - 1) % 2], t[t.length - 1]));
    }
  }
  // Each term the sum of the two before it, with or without a fixed extra.
  const extra = t[2] - t[1] - t[0];
  if (t.every((v, i) => i < 2 || v === t[i - 1] + t[i - 2] + extra)) out.add(t[t.length - 1] + t[t.length - 2] + extra);
  // Times 2, times 3, times 4 and so on, or the same with a fixed extra.
  for (const first of [1, 2]) {
    const c = t[1] - first * t[0];
    if (t.every((v, i) => i === 0 || v === (first + i - 1) * t[i - 1] + c)) out.add((first + t.length - 1) * t[t.length - 1] + c);
  }
  return out;
}

const toNumbers = (terms: (number | string)[]) => terms.map((v) => (typeof v === 'number' ? v : LETTERS.indexOf(v)));

export function solveSeries(terms: (number | string)[], options: (number | string)[]): number[] {
  const p = predictions(toNumbers(terms));
  return toNumbers(options)
    .map((v, i) => (p.has(v) ? i : -1))
    .filter((i) => i >= 0);
}

interface Made {
  terms: number[];
  b: number;
  family: string;
  letters?: true;
}

const int = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

function arithmetic(start: number, d: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => start + d * i);
}

function makeTerms(rng: () => number, level: Level): Made {
  const n = SHOWN + 1;
  switch (level) {
    case 1:
      if (rng() < 0.35) return { terms: arithmetic(int(rng, 0, 8), int(rng, 1, 2), n), b: -1.9, family: 'letters-step', letters: true };
      return { terms: arithmetic(int(rng, 1, 20), int(rng, 1, 5), n), b: -2.2, family: 'arith-small' };
    case 2: {
      const r = rng();
      if (r < 0.3) return { terms: arithmetic(int(rng, 0, 4), int(rng, 3, 3), n), b: -1.3, family: 'letters-big', letters: true };
      if (r < 0.65) {
        const d = rng() < 0.5 ? -int(rng, 2, 9) : int(rng, 6, 15);
        return { terms: arithmetic(int(rng, 20, 90), d, n), b: -1.5, family: 'arith-big' };
      }
      const start = int(rng, 1, 5);
      return { terms: Array.from({ length: n }, (_, i) => start * 2 ** i), b: -1.0, family: 'geometric' };
    }
    case 3: {
      const r = rng();
      if (r < 0.4) {
        const start = int(rng, 1, 15);
        const d0 = int(rng, 1, 5);
        const e = int(rng, 1, 3);
        const t = [start];
        for (let i = 1; i < n; i++) t.push(t[i - 1] + d0 + e * (i - 1));
        return { terms: t, b: -0.3, family: 'second-diff' };
      }
      const letters = r > 0.75;
      const a = letters ? arithmetic(int(rng, 0, 4), int(rng, 1, 2), 4) : arithmetic(int(rng, 1, 30), int(rng, 2, 6), 4);
      const bSeries = letters ? arithmetic(int(rng, 13, 25), -int(rng, 1, 3), 4) : arithmetic(int(rng, 30, 60), -int(rng, 2, 7), 4);
      const t: number[] = [];
      for (let i = 0; i < n; i++) t.push(i % 2 === 0 ? a[i / 2] : bSeries[(i - 1) / 2]);
      return letters ? { terms: t, b: 0.1, family: 'letters-interleaved', letters: true } : { terms: t, b: 0, family: 'interleaved' };
    }
    case 4: {
      if (rng() < 0.5) {
        const r = int(rng, 2, 3);
        const c = pick(rng, [-3, -2, -1, 1, 2, 3, 4, 5]);
        const t = [int(rng, 1, 4)];
        for (let i = 1; i < n; i++) t.push(r * t[i - 1] + c);
        return { terms: t, b: 0.9, family: 'affine' };
      }
      const ops: Op[] = [{ kind: '+', k: int(rng, 1, 6) }, { kind: '*', k: 2 }];
      if (rng() < 0.5) ops.reverse();
      const t = [int(rng, 1, 6)];
      for (let i = 1; i < n; i++) t.push(apply(ops[(i - 1) % 2], t[i - 1]));
      return { terms: t, b: 1.1, family: 'alternating' };
    }
    case 5: {
      const r = rng();
      if (r < 0.4) {
        const t = [int(rng, 1, 6), int(rng, 1, 9)];
        for (let i = 2; i < n; i++) t.push(t[i - 1] + t[i - 2]);
        return { terms: t, b: 1.6, family: 'sum-of-two' };
      }
      if (r < 0.75) {
        const ops: Op[] = [{ kind: '*', k: int(rng, 2, 3) }, { kind: '+', k: -int(rng, 1, 7) }];
        const t = [int(rng, 3, 9)];
        for (let i = 1; i < n; i++) t.push(apply(ops[(i - 1) % 2], t[i - 1]));
        return { terms: t, b: 1.8, family: 'alternating-minus' };
      }
      const c = pick(rng, [1, 2, 3, 5]);
      const t = [int(rng, 1, 5)];
      for (let i = 1; i < n; i++) t.push(-2 * t[i - 1] + c);
      return { terms: t, b: 2.1, family: 'affine-negative' };
    }
    case 6: {
      const r = rng();
      if (r < 0.4) {
        const k = pick(rng, [-3, -2, -1, 1, 2, 3]);
        const t = [int(rng, 2, 7), int(rng, 2, 9)];
        for (let i = 2; i < n; i++) t.push(t[i - 1] + t[i - 2] + k);
        return { terms: t, b: 2.4, family: 'sum-of-two-shift' };
      }
      if (r < 0.8) {
        let step = int(rng, 1, 6);
        let growth = int(rng, 1, 4);
        const more = int(rng, 1, 3);
        const t = [int(rng, 1, 12)];
        for (let i = 1; i < n; i++) {
          t.push(t[i - 1] + step);
          step += growth;
          growth += more;
        }
        return { terms: t, b: 2.2, family: 'third-diff' };
      }
      const c = pick(rng, [-1, 1]);
      const t = [int(rng, 1, 4)];
      for (let i = 1; i < n; i++) t.push(i * t[i - 1] + c);
      return { terms: t, b: 2.6, family: 'growing-times' };
    }
  }
}

export function generateSeries(
  rng: () => number,
  level: Level
): { spec: { terms: (number | string)[] }; options: (number | string)[]; answer: number; template: string; b: number } {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const made = makeTerms(rng, level);
    const all = made.terms;
    if (made.letters ? all.some((v) => v < 0 || v > 25) : all.some((v) => Math.abs(v) > (level === 6 ? 9999 : 999))) continue;
    const shown = all.slice(0, SHOWN);
    const answerValue = all[SHOWN];
    const p = predictions(shown);
    if (p.size !== 1 || !p.has(answerValue)) continue;
    const last = shown[SHOWN - 1];
    const lastStep = last - shown[SHOWN - 2];
    // Near misses only: a letter ten places away gives itself away.
    const candidates = made.letters
      ? shuffle(rng, [answerValue + 1, answerValue - 1, answerValue + 2, answerValue - 2, answerValue + 3, answerValue - 3, answerValue + lastStep, answerValue - lastStep])
      : shuffle(rng, [answerValue + 1, answerValue - 1, answerValue + 2, answerValue - 2, last + lastStep, answerValue + lastStep, answerValue - lastStep, last * 2, answerValue + 10, answerValue - 10]);
    const ok = (v: number) => v !== answerValue && !p.has(v) && (made.letters ? v >= 0 && v <= 25 : Math.abs(v) <= (level === 6 ? 9999 : 999));
    const distractors: number[] = [];
    for (const v of candidates) if (ok(v) && !distractors.includes(v)) distractors.push(v);
    if (distractors.length < 4) continue;
    const values = shuffle(rng, [answerValue, ...distractors.slice(0, 4)]);
    const show = (v: number) => (made.letters ? LETTERS[v] : v);
    return {
      spec: { terms: shown.map(show) },
      options: values.map(show),
      answer: values.indexOf(answerValue),
      template: `series-${made.family}`,
      b: made.b
    };
  }
  throw new Error(`could not make a level ${level} series`);
}
