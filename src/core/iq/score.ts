import type { AbilityEstimate, IqDisplay, IqLabel, IqPart, IrtParams, ItemType } from './types.ts';

export const IQ_MEAN = 100;
export const IQ_SD = 15;
export const IQ_CEILING = 140;
export const IQ_FLOOR = 70;

const GRID = Array.from({ length: 81 }, (_, i) => -4 + i / 10);

/**
 * How closely each part goes along with general ability (its correlation with it). Rounded from
 * published factor studies of adult test batteries, where these run from about 0.7 to 0.9.
 */
const LOADING: Record<IqPart, number> = { reasoning: 0.85, numbers: 0.82, spatial: 0.76, memory: 0.74, words: 0.74 };

/** Puzzle difficulties are set by rule, not measured, so each may be off by about this much. */
const DIFFICULTY_SD = 0.6;

/**
 * How far someone's knack for one kind of puzzle may sit from the skill it belongs to, together with
 * the doubt about how hard that kind is on the whole. Forward and backward digit span, for example,
 * correlate at only about .56 (Woods and others, 2011), so ten answers of one kind prove less than
 * five each of two kinds.
 */
const KIND_SD = 0.5;

/** Even an easy puzzle goes wrong now and then: a slip, a mistap, a distraction. */
const SLIP = 0.02;

export function pCorrect(theta: number, irt: IrtParams): number {
  return irt.c + (1 - irt.c) / (1 + Math.exp(-irt.a * (theta - irt.b)));
}

export interface Answer {
  kind: ItemType;
  irt: IrtParams;
  correct: boolean;
}
export type PartAnswers = Partial<Record<IqPart, Answer[]>>;

export interface TestEstimate {
  /** The parts taken together. */
  overall: AbilityEstimate;
  parts: Partial<Record<IqPart, AbilityEstimate>>;
  /** Each part minus the person's own average over the parts. */
  gaps: Partial<Record<IqPart, AbilityEstimate>>;
}

/** Weights for moving up or down the grid by a normal amount with this SD. */
const SHIFT = Array.from({ length: 31 }, (_, i) => Math.exp(-((((i - 15) * 0.1) / KIND_SD) ** 2) / 2));

/** How well each level of a part explains its answers, kind by kind. */
function likelihood(answers: Answer[]): number[] {
  const kinds = new Map<ItemType, Answer[]>();
  for (const a of answers) kinds.set(a.kind, [...(kinds.get(a.kind) ?? []), a]);
  const out = GRID.map(() => 1);
  for (const list of kinds.values()) {
    const fit = kindLikelihood(list);
    const blurred = GRID.map((_, i) =>
      // Past the ends of the grid the last value holds.
      SHIFT.reduce((sum, w, k) => sum + w * fit[Math.min(GRID.length - 1, Math.max(0, i + k - 15))]!, 0)
    );
    blurred.forEach((v, i) => (out[i]! *= v));
  }
  const max = Math.max(...out);
  return out.map((v) => v / max);
}

/** How well each level for one kind of puzzle explains the answers, scaled so the best level has 1. */
function kindLikelihood(answers: Answer[]): number[] {
  const logs = GRID.map((theta) => {
    let sum = 0;
    for (const { irt, correct } of answers) {
      // Doubt about the difficulty flattens the curve: a miss on an "easy" puzzle proves less.
      const a = irt.a / Math.sqrt(1 + ((irt.a * DIFFICULTY_SD) / 1.7) ** 2);
      const p = (1 - SLIP) * Math.max(pCorrect(theta, { ...irt, a }), 1e-12);
      sum += Math.log(correct ? p : 1 - p);
    }
    return sum;
  });
  const max = Math.max(...logs);
  return logs.map((v) => Math.exp(v - max));
}

/** For each level of general ability, how likely each level of a part is. */
const SPREAD = Object.fromEntries(
  (Object.entries(LOADING) as [IqPart, number][]).map(([part, r]) => [
    part,
    GRID.map((g) => {
      const row = GRID.map((theta) => Math.exp(-((theta - r * g) ** 2) / (2 * (1 - r * r))));
      const total = row.reduce((x, y) => x + y, 0);
      return row.map((v) => v / total);
    })
  ])
) as Record<IqPart, number[][]>;

/** A running average of estimates that each hold for one level of general ability. */
function mixer() {
  let weight = 0;
  let first = 0;
  let second = 0;
  return {
    add(w: number, mean: number, variance: number) {
      weight += w;
      first += w * mean;
      second += w * (variance + mean * mean);
    },
    result(scale = 1): AbilityEstimate {
      const theta = first / weight;
      return { theta: theta / scale, se: Math.sqrt(Math.max(0, second / weight - theta * theta)) / scale };
    }
  };
}

/**
 * Scores a test whose parts are different but related skills. Each part is normally distributed and
 * leans on one general ability; the overall score is the sum of the parts, set back to an SD of 1.
 * Treating all answers as one skill would promise a far narrower range than the test can keep.
 * The estimate is the average of what fits the answers (EAP), so it stays finite when every answer
 * is right or wrong and thin evidence is pulled toward the middle.
 */
export function estimateTest(answers: PartAnswers): TestEstimate {
  const parts = Object.keys(answers) as IqPart[];
  const n = parts.length;
  const fits = parts.map((p) => likelihood(answers[p]!));
  const overall = mixer();
  const part = parts.map(mixer);
  const gap = parts.map(mixer);
  GRID.forEach((g, gi) => {
    let weight = Math.exp((-g * g) / 2);
    const means: number[] = [];
    const variances: number[] = [];
    parts.forEach((p, k) => {
      const spread = SPREAD[p][gi];
      let total = 0;
      let mean = 0;
      let square = 0;
      for (let i = 0; i < GRID.length; i++) {
        const w = spread[i] * fits[k][i];
        total += w;
        mean += w * GRID[i];
        square += w * GRID[i] * GRID[i];
      }
      mean /= total;
      weight *= total;
      means.push(mean);
      variances.push(Math.max(0, square / total - mean * mean));
    });
    // At one level of general ability the parts are independent, so their variances add up.
    const sum = means.reduce((x, y) => x + y, 0);
    const sumVar = variances.reduce((x, y) => x + y, 0);
    overall.add(weight, sum, sumVar);
    parts.forEach((_, k) => {
      part[k].add(weight, means[k], variances[k]);
      gap[k].add(weight, means[k] - sum / n, variances[k] * (1 - 2 / n) + sumVar / (n * n));
    });
  });
  let sumSquare = 0;
  for (const p of parts) for (const q of parts) sumSquare += p === q ? 1 : LOADING[p] * LOADING[q];
  const each = (list: ReturnType<typeof mixer>[]) => Object.fromEntries(parts.map((p, k) => [p, list[k].result()]));
  return { overall: overall.result(Math.sqrt(sumSquare)), parts: each(part), gaps: each(gap) };
}

/** Parts that very likely (95%) sit above or below the person's own average. */
export function standouts(est: TestEstimate): { stronger: IqPart[]; weaker: IqPart[] } {
  const parts = Object.keys(est.gaps) as IqPart[];
  if (parts.length < 2) return { stronger: [], weaker: [] };
  const z = (p: IqPart) => est.gaps[p]!.theta / est.gaps[p]!.se;
  return { stronger: parts.filter((p) => z(p) > 1.645), weaker: parts.filter((p) => z(p) < -1.645) };
}

export function labelFor(iq: number): IqLabel {
  if (iq >= 130) return 'extremelyHigh';
  if (iq >= 120) return 'veryHigh';
  if (iq >= 110) return 'highAverage';
  if (iq >= 90) return 'average';
  if (iq >= 80) return 'lowAverage';
  if (iq >= 70) return 'veryLow';
  return 'belowRange';
}

// Abramowitz and Stegun 7.1.26, accurate to about 1e-7: plenty for a percentile.
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** Which wording a range needs, with the numbers held inside what the test can measure. */
export function rangeShape(d: IqDisplay): { key: 'range'; low: number; high: number } | { key: 'rangeUp'; low: number } | { key: 'rangeDown'; high: number } {
  if (d.high > IQ_CEILING && d.low >= IQ_FLOOR) return { key: 'rangeUp', low: Math.min(d.low, IQ_CEILING) };
  if (d.low < IQ_FLOOR && d.high <= IQ_CEILING) return { key: 'rangeDown', high: Math.max(d.high, IQ_FLOOR) };
  return { key: 'range', low: Math.max(d.low, IQ_FLOOR), high: Math.min(d.high, IQ_CEILING) };
}

export function toDisplay(est: AbilityEstimate): IqDisplay {
  const exact = IQ_MEAN + IQ_SD * est.theta;
  const margin = 1.96 * IQ_SD * est.se;
  const iq = Math.round(exact);
  let shown = String(iq);
  if (iq > IQ_CEILING) shown = `above ${IQ_CEILING}`;
  else if (iq < IQ_FLOOR) shown = `below ${IQ_FLOOR}`;
  return {
    iq,
    low: Math.round(exact - margin),
    high: Math.round(exact + margin),
    shown,
    percentile: Math.min(99, Math.max(1, Math.round(normalCdf(est.theta) * 100))),
    label: labelFor(iq)
  };
}
