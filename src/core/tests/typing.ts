// The typing test: eight sentences, each timed from the first key to the last. Speed is counted in
// words a minute with five characters as one word, and errors by comparing the texts, both the way
// the two studies did it whose numbers the result is compared with.

import { sample } from '../iq/rng.ts';
import { normalCdf } from '../iq/score.ts';
import { SENTENCES } from './sentences.ts';

export const TYPING_SENTENCES = 8;
export type TypingOn = 'keyboard' | 'touch';

export interface TypingRun {
  id: string;
  at: string;
  on: TypingOn;
  lang: 'en' | 'de';
  /** Mean over the sentences, words a minute. */
  wpm: number;
  /** Mistakes left in the text, in percent of its characters. */
  errors: number;
}

export const typingSentences = (lang: 'en' | 'de', rng: () => number): string[] => sample(rng, [...SENTENCES[lang]], TYPING_SENTENCES);

/** Phones turn straight quotes and dots into typographic ones; that is not a mistake. */
const plain = (s: string) => s.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c-\u201e]/g, '"').replace(/\u2026/g, '...').replace(/\s+/g, ' ').trim();

/** The fewest single-character changes that turn one text into the other. */
export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
}

export interface TypedSentence {
  target: string;
  typed: string;
  ms: number;
}

export function typingResult(list: readonly TypedSentence[]): Pick<TypingRun, 'wpm' | 'errors'> {
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / Math.max(1, values.length);
  const one = (n: number) => Math.round(n * 10) / 10;
  return {
    wpm: one(mean(list.map((s) => plain(s.typed).length / 5 / (Math.max(1, s.ms) / 60_000)))),
    errors: one(mean(list.map((s) => (100 * editDistance(plain(s.target), plain(s.typed))) / Math.max(plain(s.target).length, plain(s.typed).length, 1))))
  };
}

/** Enough of the sentence is there to go on; the rest shows up as mistakes. */
export const longEnough = (target: string, typed: string): boolean => plain(typed).length >= plain(target).length * 0.8;

/**
 * Speeds in words a minute. Keyboard: 168,000 people, Dhakal and others 2018 (CHI). Touch screen:
 * 37,370 people, Palin and others 2019 (MobileHCI). All typed English, and chose to take part.
 */
export const TYPING_NORMS: Record<TypingOn, { mean: number; sd: number; skew: number; people: number }> = {
  keyboard: { mean: 51.56, sd: 20.2, skew: 0.513, people: 168_000 },
  touch: { mean: 36.17, sd: 13.22, skew: 0.72, people: 37_370 }
};

/**
 * How many of 100 people in the study were slower. The papers give mean, spread and skewness, not
 * the full table, so this is a gamma curve with those three (Wilson-Hilferty). It meets the points
 * the papers do give: a tenth below 26 and a tenth above 78 on keyboards, three quarters below 44 on phones.
 */
export function slowerThan(wpm: number, on: TypingOn): number {
  const { mean, sd, skew } = TYPING_NORMS[on];
  const base = 1 + (skew / 2) * ((wpm - mean) / sd);
  if (base <= 0) return 0;
  // Someone is always faster.
  return Math.min(99, Math.round(100 * normalCdf((6 / skew) * (Math.cbrt(base) - 1) + skew / 6)));
}

/** The fastest run on one kind of keyboard; the two are not comparable. */
export function bestTyping(runs: readonly TypingRun[], on: TypingOn): TypingRun | undefined {
  return runs.filter((r) => r.on === on).reduce<TypingRun | undefined>((best, r) => (!best || r.wpm > best.wpm ? r : best), undefined);
}
