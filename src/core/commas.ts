// Questions about commas: the right sentence is stored, the learner gets it without its commas and
// taps the words a comma belongs after. An answer is the list of those words, counted from 0.

import type { Question } from './types.ts';

/** The sentence as single words, and after which of them it has a comma. */
export function splitCommas(sentence: string): { words: string[]; after: number[] } {
  const after: number[] = [];
  const words = sentence.trim().split(/\s+/).filter(Boolean).map((word, i) => {
    if (!word.endsWith(',')) return word;
    after.push(i);
    return word.slice(0, -1);
  });
  return { words, after };
}

/** Every way to set the commas that counts. The first one is shown as the solution. */
function solutions(q: Question): number[][] {
  const list = Array.isArray(q.answer) ? q.answer : [q.answer];
  return list.flatMap((a) => (typeof a === 'string' && a.trim() ? [splitCommas(a).after] : []));
}

export function commaWords(q: Question): string[] {
  const first = Array.isArray(q.answer) ? q.answer[0] : q.answer;
  return typeof first === 'string' ? splitCommas(first).words : [];
}

export function withCommas(words: readonly string[], after: readonly number[]): string {
  return words.map((w, i) => (after.includes(i) ? `${w},` : w)).join(' ');
}

/** The solution closest to what was set, with the commas missing and the ones too many. */
export function commaMistakes(q: Question, given: unknown): { right: number[]; missing: number[]; extra: number[] } {
  const set = Array.isArray(given) ? given.filter((i): i is number => Number.isInteger(i)) : [];
  const all = solutions(q).map((right) => ({ right, missing: right.filter((i) => !set.includes(i)), extra: set.filter((i) => !right.includes(i)) }));
  const wrong = (m: { missing: number[]; extra: number[] }) => m.missing.length + m.extra.length;
  return all.reduce((best, m) => (wrong(m) < wrong(best) ? m : best), all[0] ?? { right: [], missing: [], extra: set });
}

export function gradeCommas(q: Question, given: unknown): boolean {
  if (!Array.isArray(given) || solutions(q).length === 0) return false;
  const { missing, extra } = commaMistakes(q, given);
  return missing.length === 0 && extra.length === 0;
}
