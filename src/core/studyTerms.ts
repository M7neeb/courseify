// The words the study games play with: a course's glossary terms (or, without a glossary, its short
// flashcard fronts), each with its meaning as the clue and the lesson that uses it.

import { courseGlossary, glossaryTerms } from './glossary.ts';
import { lessonUsing, plainText } from './search.ts';
import type { Lang } from './localize.ts';
import type { Course, GlossaryEntry } from './types.ts';

export type StudyGame = 'memory' | 'wordsearch' | 'wordguess' | 'hangman';
export const STUDY_GAMES: readonly StudyGame[] = ['memory', 'wordsearch', 'wordguess', 'hangman'];

export interface StudyTerm {
  /** The term in lower case; stable while the course keeps the term. */
  id: string;
  term: string;
  /** The meaning as plain text. */
  meaning: string;
  /** The meaning with the term blanked out, so the clue never gives the answer away. */
  clue: string;
  /** The term's letters only, in capitals: "ER-Modell" is ERMODELL, "ß" is SS. */
  letters: string;
  lessonId?: string;
}

/** Capitals the German way (ß becomes SS), letters only. */
export function lettersOf(text: string): string {
  return text.toLocaleUpperCase('de-DE').replace(/[^\p{L}]/gu, '');
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The meaning with every spelling of the term replaced by a blank. */
export function blankOut(meaning: string, words: readonly string[]): string {
  const list = [...new Set(words.map((w) => w.trim()).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length);
  if (list.length === 0) return meaning;
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${list.map(escape).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  return meaning.replace(pattern, '___');
}

/** Every term of a course, or of one of its units, in the reading language. Each term once. */
export function studyTerms(course: Course, lang: Lang, moduleId?: string): StudyTerm[] {
  const module = moduleId ? course.modules.find((m) => m.id === moduleId) : undefined;
  const scope: Course = module ? { ...course, glossary: undefined, modules: [module] } : course;
  const entries = courseGlossary(scope);
  const out: StudyTerm[] = [];
  const seen = new Set<string>();
  const everyWay = (entry: GlossaryEntry) => [entry.term, ...(entry.aliases ?? []), ...Object.values(entry.i18n ?? {}).flatMap((x) => [x.term ?? '', ...(x.aliases ?? [])])];
  for (const entry of entries) {
    const [shown] = glossaryTerms([entry], lang);
    if (!shown) continue;
    const id = shown.term.toLocaleLowerCase();
    // Bold and code marks go first: plainText would leave a space where each one was.
    const meaning = plainText(shown.definition.replace(/\*\*|\*|`/g, ''));
    if (seen.has(id) || !meaning || lettersOf(shown.term).length < 2) continue;
    seen.add(id);
    const lessonId = lessonUsing(course, everyWay(entry));
    out.push({ id, term: shown.term, meaning, clue: blankOut(meaning, everyWay(entry)), letters: lettersOf(shown.term), ...(lessonId ? { lessonId } : {}) });
  }
  return out;
}

/** Terms that fit a word search: letters only (no digits), 3 to 12 letters. */
export function fitsWordSearch(t: StudyTerm): boolean {
  return !/\d/.test(t.term) && t.letters.length >= 3 && t.letters.length <= 12;
}

/** Terms that fit the guessing game: one word (a hyphen is fine), no digits, 4 to 10 letters. */
export function fitsWordGuess(t: StudyTerm): boolean {
  return !/[\s\d/]/.test(t.term) && t.letters.length >= 4 && t.letters.length <= 10;
}

/** Terms that fit Hangman: at least 3 letters, short enough for one or two lines on a phone. */
export function fitsHangman(t: StudyTerm): boolean {
  return t.letters.length >= 3 && t.term.length <= 28;
}

/** The fewest fitting terms a game needs before a course is offered for it. */
export const MIN_TERMS: Record<StudyGame, number> = { memory: 4, wordsearch: 4, wordguess: 1, hangman: 1 };

export function termsFor(game: StudyGame, terms: readonly StudyTerm[]): StudyTerm[] {
  if (game === 'wordsearch') return terms.filter(fitsWordSearch);
  if (game === 'wordguess') return terms.filter(fitsWordGuess);
  if (game === 'hangman') return terms.filter(fitsHangman);
  return [...terms];
}
