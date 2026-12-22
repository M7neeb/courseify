// Span tasks: digits, lit squares in a 4x4 grid, or digits mixed with letters are shown one at a time
// and given back in the same order, in reverse, or sorted. Two tries per length; two misses at one
// length end the task.

import { sample, shuffle } from './rng.ts';
import type { IrtParams } from './types.ts';

/** `digitSpan` and `spatialSpan` run backwards; their names are older than the other two. */
export type SpanKind = 'digitForward' | 'digitSpan' | 'spatialSpan' | 'letterNumber';

/** The order the tasks come in when a test has several. */
export const SPAN_ORDER: SpanKind[] = ['digitForward', 'digitSpan', 'spatialSpan', 'letterNumber'];

export interface SpanState {
  kind: SpanKind;
  length: number;
  trialAtLength: 0 | 1;
  missesAtLength: number;
  done: boolean;
  trials: { length: number; correct: boolean }[];
}

const START: Record<SpanKind, number> = { digitForward: 4, digitSpan: 3, spatialSpan: 2, letterNumber: 2 };
/**
 * The length an average adult gets right half the time; one digit more or less is about one SD.
 * Digits: Woods and others 2011 (6.5 forward, 4.9 backward, SD 1.0 to 1.1, ages 18 to 65), backward a
 * little higher because the digits are seen, not heard. Squares: Brunetti and others 2014 (longest row
 * 5.0, which is about 0.3 more than this measure). The mixed rows are an estimate.
 */
const TYPICAL: Record<SpanKind, number> = { digitForward: 6.5, digitSpan: 5.1, spatialSpan: 4.8, letterNumber: 5 };
const MAX: Record<SpanKind, number> = { digitForward: 11, digitSpan: 9, spatialSpan: 7, letterNumber: 8 };

// Letters are the numbers from 10 up, so sorting a mixed row by number puts digits first, then letters.
const A = 10;
/** Without I, O and Q, which look like digits or each other. */
const LETTERS = [...'ABCDEFGHJKLMNPRSTUVWXYZ'];
export const spanLabel = (v: number): string => (v < A ? String(v) : String.fromCharCode(65 + v - A));

/** What someone typed, as the numbers a row is made of; anything else is ignored. */
export function readTyped(text: string): number[] {
  return [...text.toUpperCase()].flatMap((ch) => (/[0-9]/.test(ch) ? [Number(ch)] : /[A-Z]/.test(ch) ? [ch.charCodeAt(0) - 65 + A] : []));
}

/** The reply a row asks for. */
export function expectedReply(kind: SpanKind, shown: readonly number[]): number[] {
  if (kind === 'digitForward') return [...shown];
  if (kind === 'letterNumber') return [...shown].sort((a, b) => a - b);
  return [...shown].reverse();
}

export function startSpan(kind: SpanKind): SpanState {
  return { kind, length: START[kind], trialAtLength: 0, missesAtLength: 0, done: false, trials: [] };
}

export function nextSequence(state: SpanState, rng: () => number): number[] {
  if (state.kind === 'letterNumber') {
    const digits = Math.ceil(state.length / 2);
    for (;;) {
      const row = shuffle(rng, [
        ...sample(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9], digits),
        ...sample(rng, LETTERS, state.length - digits).map((l) => l.charCodeAt(0) - 65 + A)
      ]);
      // A row that is already in order would ask for nothing.
      if (expectedReply('letterNumber', row).some((v, i) => v !== row[i])) return row;
    }
  }
  const out: number[] = [];
  if (state.kind !== 'spatialSpan') {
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
  const wanted = expectedReply(state.kind, shown);
  const correct = answer.length === wanted.length && answer.every((v, i) => v === wanted[i]);
  const trials = [...state.trials, { length: state.length, correct }];
  const misses = state.missesAtLength + (correct ? 0 : 1);
  if (state.trialAtLength === 0) return { ...state, trials, trialAtLength: 1, missesAtLength: misses };
  if (misses >= 2 || state.length >= MAX[state.kind]) return { ...state, trials, missesAtLength: misses, done: true };
  return { ...state, trials, length: state.length + 1, trialAtLength: 0, missesAtLength: 0 };
}

export function spanIrt(kind: SpanKind, length: number): IrtParams {
  return { a: 1.3, b: Math.round((length - TYPICAL[kind]) * 100) / 100, c: 0 };
}
