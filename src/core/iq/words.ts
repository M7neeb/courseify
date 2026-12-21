// Word puzzles are written by hand for each language (German ones are written in German, not
// translated), so they can't be checked by a solver. `reviewed` marks the ones a person has read.

import en from '../../assets/iq/words.en.json' with { type: 'json' };
import de from '../../assets/iq/words.de.json' with { type: 'json' };

export interface WordsItem {
  id: string;
  type: 'analogy' | 'vocab';
  prompt: string;
  options: string[];
  answer: number;
  b: number;
  reviewed: boolean;
  practice?: true;
}

export const WORDS: Record<'en' | 'de', WordsItem[]> = {
  en: en as WordsItem[],
  de: de as WordsItem[]
};

export function validateWords(items: WordsItem[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) problems.push(`duplicate id ${item.id}`);
    ids.add(item.id);
    if (item.options.length !== 5) problems.push(`${item.id}: needs 5 options`);
    const lower = item.options.map((o) => o.trim().toLowerCase());
    if (new Set(lower).size !== lower.length) problems.push(`${item.id}: two options are the same`);
    if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.options.length) problems.push(`${item.id}: answer out of range`);
    if (lower.includes(item.prompt.trim().toLowerCase())) problems.push(`${item.id}: an option repeats the prompt`);
  }
  return problems;
}
