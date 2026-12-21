// The speed test: is one of the two marks on the left also in the row on the right? Two minutes,
// as many rows as you can. Wrong answers are taken off, so guessing gains nothing.

import { pick, sample } from '../iq/rng.ts';

export const SPEED_MS = 120_000;
/** How many different marks there are; the drawings are in Mark.svelte. */
export const MARKS = 14;
export const ROW = 5;

export interface SpeedRow {
  look: number[];
  row: number[];
  hit: boolean;
}

export interface SpeedRun {
  id: string;
  at: string;
  right: number;
  wrong: number;
}

/** Marks 0 and 1, 2 and 3 and so on look alike, so a quick glance is not enough. */
const twin = (m: number) => m ^ 1;

export function speedRow(rng: () => number): SpeedRow {
  const all = Array.from({ length: MARKS }, (_, i) => i);
  let look = sample(rng, all, 2);
  while (look[0] === twin(look[1])) look = sample(rng, all, 2);
  const hit = rng() < 0.5;
  const near = twin(pick(rng, look));
  const others = sample(rng, all.filter((m) => !look.includes(m) && m !== near), ROW - 1);
  const row = hit ? [pick(rng, look), ...others] : [near, ...others];
  return { look, row: sample(rng, row, ROW), hit };
}

export const speedScore = (r: Pick<SpeedRun, 'right' | 'wrong'>): number => Math.max(0, r.right - r.wrong);

export function bestSpeed(runs: SpeedRun[]): SpeedRun | undefined {
  return runs.reduce<SpeedRun | undefined>((best, r) => (!best || speedScore(r) > speedScore(best) ? r : best), undefined);
}
