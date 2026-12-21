import type { AbilityEstimate, IqDisplay, IqLabel, IrtParams } from './types.ts';

export const IQ_MEAN = 100;
export const IQ_SD = 15;
export const IQ_CEILING = 140;
export const IQ_FLOOR = 70;

const GRID_MIN = -4;
const GRID_MAX = 4;
const GRID_POINTS = 161;
const GRID = Array.from({ length: GRID_POINTS }, (_, i) => GRID_MIN + ((GRID_MAX - GRID_MIN) * i) / (GRID_POINTS - 1));

export function pCorrect(theta: number, irt: IrtParams): number {
  return irt.c + (1 - irt.c) / (1 + Math.exp(-irt.a * (theta - irt.b)));
}

/**
 * Expected a posteriori estimate with a standard normal prior. EAP stays finite when every answer is
 * right or wrong, and pulls thin evidence toward the middle instead of overclaiming.
 */
export function estimateAbility(items: { irt: IrtParams; correct: boolean }[]): AbilityEstimate {
  const logPost = GRID.map((theta) => {
    let sum = -0.5 * theta * theta;
    for (const it of items) {
      const p = Math.min(Math.max(pCorrect(theta, it.irt), 1e-12), 1 - 1e-12);
      sum += it.correct ? Math.log(p) : Math.log(1 - p);
    }
    return sum;
  });
  const max = Math.max(...logPost);
  const weights = logPost.map((v) => Math.exp(v - max));
  const total = weights.reduce((a, b) => a + b, 0);
  let mean = 0;
  for (let i = 0; i < GRID.length; i++) mean += GRID[i] * weights[i];
  mean /= total;
  let variance = 0;
  for (let i = 0; i < GRID.length; i++) variance += (GRID[i] - mean) ** 2 * weights[i];
  variance /= total;
  return { theta: mean, se: Math.sqrt(variance) };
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
