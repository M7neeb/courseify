// Which formulas a search, a test or a school subject is about.

import type { Formula, FormulaShelf } from './formula.ts';
import { FORMULAS } from './list.ts';

export const SHELVES: readonly FormulaShelf[] = ['electric', 'maths', 'it', 'physics', 'business'];

const fold = (text: string) => text.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const wordsOf = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const TEXT = new Map(FORMULAS.map((f) => [f.id, wordsOf([f.de, f.en, f.words ?? '', ...Object.values(f.vars).flatMap((v) => [v.de, v.en])].join(' '))]));
/** What the formula is about, without its quantities: "current" alone does not make it a match for a test. */
const TOPIC = new Map(FORMULAS.map((f) => [f.id, wordsOf([f.de, f.en, f.words ?? ''].join(' '))]));

/** Formulas that hold every word typed, those with it in their name first. */
export function searchFormulas(query: string, lang: string): Formula[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  const inName = (f: Formula) => wordsOf(lang === 'de' ? f.de : f.en);
  const has = (list: readonly string[]) => words.every((w) => list.some((x) => x.startsWith(w) || (w.length > 3 && x.includes(w))));
  return FORMULAS.filter((f) => has(TEXT.get(f.id)!)).sort((a, b) => Number(has(inName(b))) - Number(has(inName(a))));
}

const SUBJECTS: [FormulaShelf, RegExp][] = [
  ['electric', /elektro|electr|^et$|energietechnik|mechatronik/],
  ['maths', /mathe|maths?$|^ma?$/],
  ['physics', /physi|^ph$/],
  ['business', /wirtschaft|business|econom|^bwl|^rewe|rechnungswesen|^wl$|^wiso/],
  ['it', /informat|^it\b|it-|netzwerk|network|computer|systeme|programmier|hardware|datenverarbeitung/]
];

/** The shelf of a school subject, or none ("Deutsch"). */
export function shelfOf(subject: string): FormulaShelf | null {
  const name = fold(subject.trim());
  return SUBJECTS.find(([, re]) => re.test(name))?.[0] ?? null;
}

const COMMON = new Set(['elektrotechnik', 'mathematik', 'physik', 'informationstechnik', 'wirtschaft', 'klausur', 'klassenarbeit', 'arbeit', 'test', 'thema', 'themen', 'formeln', 'einfuehrung', 'grundlagen', 'aufgaben', 'uebungen', 'zwei', 'drei', 'eine', 'einer', 'eines', 'with', 'from', 'your', 'sowie', 'nach', 'ueber', 'three']);

/** The formulas a test of this subject needs, going by the words of its topics. Best ones first. */
export function formulasFor(subject: string, topics: readonly string[], limit = 6): Formula[] {
  const shelf = shelfOf(subject);
  // A subject it cannot place ("Lernfeld 5", "Englisch") needs words that leave no doubt.
  const wanted = [...new Set(topics.flatMap(wordsOf))].filter((w) => w.length >= (shelf ? 4 : 7) && !COMMON.has(w));
  if (wanted.length === 0) return [];
  // "Reihen- und Parallelschaltung" asks for "Reihenschaltung" too; "Funktion" fits "Funktionen".
  const fits = (w: string, x: string) => x === w || (w.length >= 5 && x.length >= 5 && (x.startsWith(w) || w.startsWith(x)));
  return FORMULAS.map((f) => {
    const words = TOPIC.get(f.id)!;
    return { f, score: wanted.filter((w) => words.some((x) => fits(w, x))).length };
  })
    .filter((x) => x.score > 0 && (shelf === null || x.f.shelf === shelf))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.f);
}

/** Others of the same kind, for the end of a formula's page. */
export function relatedTo(formula: Formula, limit = 4): Formula[] {
  const own = new Set(wordsOf(formula.words ?? ''));
  return FORMULAS.filter((f) => f !== formula && f.shelf === formula.shelf)
    .map((f) => ({ f, n: wordsOf(f.words ?? '').filter((w) => own.has(w)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit)
    .map((x) => x.f);
}
