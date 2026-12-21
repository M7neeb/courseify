// Rules of the four study games: Memory, word search, word guess and Hangman. Pure, so the screens
// only draw and the tests can play whole rounds.

import { seededRng, type Rng } from './drills.ts';
import type { StudyTerm } from './studyTerms.ts';

export function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A few terms for one round, picked at random. */
export function pickTerms(terms: readonly StudyTerm[], n: number, rng: Rng): StudyTerm[] {
  return shuffle(terms, rng).slice(0, n);
}

// ---------- Memory ----------

export const MEMORY_PAIRS = 6;

/** Card i shows pair `order[i] >> 1`: the term when even, the meaning when odd. */
export interface MemoryState {
  order: number[];
  /** Pairs found. */
  matched: number[];
  /** Cards face up that are not matched yet (none, one, or the two of a miss). */
  up: number[];
  moves: number;
}

export function dealMemory(pairs: number, rng: Rng): MemoryState {
  return { order: shuffle(Array.from({ length: pairs * 2 }, (_, i) => i), rng), matched: [], up: [], moves: 0 };
}

export const pairOf = (s: MemoryState, card: number): number => s.order[card]! >> 1;

/** Turns a card over. A third tap after a miss first turns the two missed cards back. */
export function flipCard(s: MemoryState, card: number): MemoryState {
  if (card < 0 || card >= s.order.length || s.matched.includes(pairOf(s, card))) return s;
  let up = s.up.length >= 2 ? [] : s.up;
  if (up.includes(card)) return s;
  up = [...up, card];
  if (up.length < 2) return { ...s, up };
  const moves = s.moves + 1;
  if (pairOf(s, up[0]!) === pairOf(s, up[1]!)) return { ...s, up: [], matched: [...s.matched, pairOf(s, card)], moves };
  return { ...s, up, moves };
}

/** Two cards face up that don't match: the screen turns them back after a moment. */
export const memoryMiss = (s: MemoryState): boolean => s.up.length === 2;
export const memoryDone = (s: MemoryState): boolean => s.matched.length * 2 === s.order.length;

// ---------- Word search ----------

export interface WordSearch {
  size: number;
  /** size x size letters, row by row. */
  grid: string[];
  /** Where each term was put: its squares from first to last letter. */
  placed: { id: string; cells: number[] }[];
}

const DIRS: readonly [number, number][] = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];

/** Every place where a word fits what is already in the grid. */
function spotsFor(word: readonly string[], grid: readonly string[], size: number): number[][] {
  const spots: number[][] = [];
  const last = word.length - 1;
  for (const [dr, dc] of DIRS) {
    for (let r0 = 0; r0 < size; r0++) {
      for (let c0 = 0; c0 < size; c0++) {
        const r1 = r0 + dr * last;
        const c1 = c0 + dc * last;
        if (r1 < 0 || c1 < 0 || r1 >= size || c1 >= size) continue;
        const cells = word.map((_, k) => (r0 + dr * k) * size + c0 + dc * k);
        if (cells.every((cell, k) => !grid[cell] || grid[cell] === word[k])) spots.push(cells);
      }
    }
  }
  return spots;
}

/** Fresh starts when a word finds no place. Long words need a few now and then. */
const LAYOUTS = 60;

/** Hides the terms in a grid, across, down and diagonally, either way round. Terms that don't fit are left out. */
export function makeWordSearch(terms: readonly StudyTerm[], rng: Rng): WordSearch {
  const longest = Math.max(0, ...terms.map((t) => t.letters.length));
  const size = longest <= 10 ? 10 : 12;
  let grid: string[] = [];
  let placed: WordSearch['placed'] = [];
  // Longest first: they are the hardest to fit.
  const words = terms.filter((t) => t.letters.length <= size).sort((a, b) => b.letters.length - a.letters.length);
  for (let layout = 0; layout < LAYOUTS; layout++) {
    const g: string[] = Array(size * size).fill('');
    const done: WordSearch['placed'] = [];
    for (const term of words) {
      const word = [...term.letters];
      const spots = spotsFor(word, g, size);
      const cells = spots[Math.floor(rng() * spots.length)];
      if (!cells) continue;
      cells.forEach((cell, k) => (g[cell] = word[k]!));
      done.push({ id: term.id, cells });
    }
    if (layout === 0 || done.length > placed.length) {
      grid = g;
      placed = done;
    }
    if (placed.length === words.length) break;
  }
  // The filler letters come from the hidden words, so Ä, Ö and Ü don't give a word away.
  const pool = terms.flatMap((t) => [...t.letters]);
  const letters = pool.length > 0 ? pool : [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = letters[Math.floor(rng() * letters.length)]!;
  const order = new Map(terms.map((t, i) => [t.id, i]));
  placed.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { size, grid, placed };
}

/** The squares on a straight line from one square to another, or null if they are not in a line. */
export function lineBetween(size: number, from: number, to: number): number[] | null {
  const r0 = Math.floor(from / size);
  const c0 = from % size;
  const dr = Math.floor(to / size) - r0;
  const dc = (to % size) - c0;
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  const n = Math.max(Math.abs(dr), Math.abs(dc));
  const sr = Math.sign(dr);
  const sc = Math.sign(dc);
  return Array.from({ length: n + 1 }, (_, k) => (r0 + sr * k) * size + c0 + sc * k);
}

/** Which term, not found yet, a line of squares spells (read either way). */
export function wordAt(ws: WordSearch, cells: readonly number[], terms: readonly StudyTerm[], found: readonly string[]): StudyTerm | undefined {
  if (cells.length < 2) return undefined;
  const text = cells.map((c) => ws.grid[c]).join('');
  const back = [...text].reverse().join('');
  return terms.find((t) => !found.includes(t.id) && ws.placed.some((p) => p.id === t.id) && (t.letters === text || t.letters === back));
}

// ---------- Word guess ----------

export type LetterMark = 'right' | 'place' | 'none';

/** Marks a guess the usual way: right place, in the word elsewhere, or not in it. Repeated letters are counted. */
export function markGuess(answer: string, guess: string): LetterMark[] {
  const a = [...answer];
  const g = [...guess];
  const marks: LetterMark[] = g.map(() => 'none');
  const left = new Map<string, number>();
  g.forEach((ch, i) => {
    if (a[i] === ch) marks[i] = 'right';
    else left.set(a[i]!, (left.get(a[i]!) ?? 0) + 1);
  });
  g.forEach((ch, i) => {
    if (marks[i] === 'right') return;
    const n = left.get(ch) ?? 0;
    if (n > 0) {
      marks[i] = 'place';
      left.set(ch, n - 1);
    }
  });
  return marks;
}

/** The best mark each letter got so far, for colouring the keyboard. */
export function keyMarks(answer: string, guesses: readonly string[]): Map<string, LetterMark> {
  const rank = { none: 0, place: 1, right: 2 } as const;
  const out = new Map<string, LetterMark>();
  for (const guess of guesses) {
    markGuess(answer, guess).forEach((m, i) => {
      const ch = guess[i]!;
      const old = out.get(ch);
      if (!old || rank[m] > rank[old]) out.set(ch, m);
    });
  }
  return out;
}

export const GUESS_TRIES = 6;

/** Keyboard rows: QWERTZ with umlauts for German courses, QWERTY for English. */
export function keyboardRows(lang: 'de' | 'en', answer = ''): string[][] {
  const rows = lang === 'de' ? ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNM'] : ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  const keys = rows.map((r) => [...r]);
  // A letter of the answer that the keyboard lacks (an umlaut in an English course) gets a key.
  const extra = [...new Set(answer)].filter((ch) => !keys.some((r) => r.includes(ch)));
  if (extra.length > 0) keys[2] = [...keys[2]!, ...extra];
  return keys;
}

// ---------- Hangman ----------

export const HANGMAN_MISSES = 7;

/** The term as shown: guessed letters, blanks for the others; spaces, hyphens and digits are shown. */
export function hangmanMask(term: string, guessed: readonly string[]): (string | null)[] {
  return [...term].map((ch) => {
    const up = ch.toLocaleUpperCase('de-DE');
    if (!/\p{L}/u.test(ch)) return ch;
    // ß has no one-letter capital (SS), so it opens with S.
    if (up.length !== 1) return guessed.includes(up[0]!) ? ch : null;
    return guessed.includes(up) ? ch : null;
  });
}

export const hangmanWon = (term: string, guessed: readonly string[]): boolean => hangmanMask(term, guessed).every((x) => x !== null);
export const hangmanMisses = (letters: string, guessed: readonly string[]): number => guessed.filter((g) => !letters.includes(g)).length;

/** A letter for help: one not guessed yet that is in the word, chosen at random. */
export function hintLetter(letters: string, known: readonly string[], rng: Rng = Math.random): string | undefined {
  const open = [...new Set(letters)].filter((ch) => !known.includes(ch));
  return open.length > 0 ? open[Math.floor(rng() * open.length)] : undefined;
}

export { seededRng };
