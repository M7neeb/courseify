// Backward span tasks: digits (or lit squares in a 4x4 grid) are shown one at a time and repeated in
// reverse. Two tries per length; two misses at one length end the task.

import type { IrtParams } from './types.ts';

export type SpanKind = 'digitSpan' | 'spatialSpan';

export interface SpanState {
  kind: SpanKind;
  length: number;
  trialAtLength: 0 | 1;
  missesAtLength: number;
  done: boolean;
  trials: { length: number; correct: boolean }[];
}

const START: Record<SpanKind, number> = { digitSpan: 3, spatialSpan: 2 };
const MAX: Record<SpanKind, number> = { digitSpan: 9, spatialSpan: 7 };

export function startSpan(kind: SpanKind): SpanState {
  return { kind, length: START[kind], trialAtLength: 0, missesAtLength: 0, done: false, trials: [] };
}

export function nextSequence(state: SpanState, rng: () => number): number[] {
  const out: number[] = [];
  if (state.kind === 'digitSpan') {
    while (out.length < state.length) {
      const d = Math.floor(rng() * 10);
      if (d !== out[out.length - 1]) out.push(d);
    }
  } else {
    while (out.length < state.length) {
      const cell = Math.floor(rng() * 16);
      if (!out.includes(cell)) out.push(cell);
    }
  }
  return out;
}

export function recordSpan(state: SpanState, shown: number[], answer: number[]): SpanState {
  const correct = answer.length === shown.length && answer.every((v, i) => v === shown[shown.length - 1 - i]);
  const trials = [...state.trials, { length: state.length, correct }];
  const misses = state.missesAtLength + (correct ? 0 : 1);
  if (state.trialAtLength === 0) return { ...state, trials, trialAtLength: 1, missesAtLength: misses };
  if (misses >= 2 || state.length >= MAX[state.kind]) return { ...state, trials, missesAtLength: misses, done: true };
  return { ...state, trials, length: state.length + 1, trialAtLength: 0, missesAtLength: 0 };
}

export function spanIrt(kind: SpanKind, length: number): IrtParams {
  const b = -2.4 + 0.8 * (length - START[kind]);
  return { a: 1.3, b: Math.round(b * 100) / 100, c: 0 };
}
