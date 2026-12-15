// What the study games keep: rounds played and won, streaks, bests, the course last played, and each
// game's unfinished round. Help rounds count as played and nothing else.

import { STUDY_GAMES, type StudyGame, type StudyTerm } from './studyTerms.ts';
import type { MemoryState, WordSearch } from './studyGames.ts';
import { MISSED_CAP } from './termFocus.ts';

/** A round in progress. It carries its own terms, so it still opens after the course changes. */
export interface StudyRound {
  courseId: string;
  moduleId?: string;
  terms: StudyTerm[];
  help: boolean;
  /** Time played so far. */
  ms: number;
  at: string;
  memory?: MemoryState;
  search?: WordSearch & { found: string[] };
  /** Word guess: the guesses so far. */
  guesses?: string[];
  /** Word guess: the places whose letter help showed. */
  hints?: number[];
  /** Hangman: the letters tried. */
  tried?: string[];
}

export interface StudyStats {
  played: number;
  /** Rounds won without help. */
  won: number;
  /** Wins without help in a row (word guess and Hangman). */
  streak: number;
  bestStreak: number;
  /** Memory: fewest moves for a full round. */
  bestMoves?: number;
  /** Memory: the time of that round. Word search: the fastest full round. */
  bestMs?: number;
  current?: StudyRound;
}

export type StudyRecord = Record<StudyGame, StudyStats> & {
  course?: string;
  module?: string;
  /** Per course, the terms lost in a word game and not won since, oldest first. */
  missed?: Record<string, string[]>;
};

export const emptyStats = (): StudyStats => ({ played: 0, won: 0, streak: 0, bestStreak: 0 });

export function emptyStudy(): StudyRecord {
  return { memory: emptyStats(), wordsearch: emptyStats(), wordguess: emptyStats(), hangman: emptyStats() };
}

export interface RoundResult {
  won: boolean;
  help: boolean;
  ms: number;
  moves?: number;
  /** A full-size round (6 pairs, 6 or more hidden words), the only kind that sets a best. */
  full?: boolean;
}

/** A finished round. */
export function recordStudy(r: StudyRecord, game: StudyGame, res: RoundResult): { next: StudyRecord; newBest: boolean } {
  const s: StudyStats = { ...r[game], played: r[game].played + 1 };
  delete s.current;
  let newBest = false;
  if (!res.help) {
    if (res.won) {
      s.won += 1;
      s.streak += 1;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    } else s.streak = 0;
  }
  if (res.won && !res.help && res.full) {
    if (game === 'memory' && res.moves !== undefined) {
      if (s.bestMoves === undefined || res.moves < s.bestMoves || (res.moves === s.bestMoves && res.ms < (s.bestMs ?? Infinity))) {
        s.bestMoves = res.moves;
        s.bestMs = res.ms;
        newBest = true;
      }
    } else if (game === 'wordsearch' && (s.bestMs === undefined || res.ms < s.bestMs)) {
      s.bestMs = res.ms;
      newBest = true;
    }
  }
  return { next: { ...r, [game]: s }, newBest };
}

const later = (a: StudyRound | undefined, b: StudyRound | undefined) => (!a ? b : !b ? a : b.at > a.at ? b : a);
const minOf = (a: number | undefined, b: number | undefined) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));

function mergeStats(a: StudyStats, b: StudyStats): StudyStats {
  // The streak goes with the device that played more: the two can't be added up.
  const more = b.played > a.played ? b : a;
  const out: StudyStats = { played: Math.max(a.played, b.played), won: Math.max(a.won, b.won), streak: more.streak, bestStreak: Math.max(a.bestStreak, b.bestStreak) };
  const am = a.bestMoves ?? Infinity;
  const bm = b.bestMoves ?? Infinity;
  if (am !== Infinity || bm !== Infinity) {
    const win = bm < am || (bm === am && (b.bestMs ?? Infinity) < (a.bestMs ?? Infinity)) ? b : a;
    out.bestMoves = win.bestMoves;
    if (win.bestMs !== undefined) out.bestMs = win.bestMs;
  } else {
    const ms = minOf(a.bestMs, b.bestMs);
    if (ms !== undefined) out.bestMs = ms;
  }
  const current = later(a.current, b.current);
  if (current) out.current = current;
  return out;
}

export function mergeStudy(a: StudyRecord | undefined, b: StudyRecord | undefined): StudyRecord | undefined {
  if (!a || !b) return a ?? b;
  const out = emptyStudy();
  for (const g of STUDY_GAMES) out[g] = mergeStats(a[g], b[g]);
  // The course last chosen on either device; there is no date to go by, so the incoming one wins.
  const course = b.course ?? a.course;
  if (course) out.course = course;
  const module = b.course ? b.module : a.module;
  if (module) out.module = module;
  // Lost terms from both devices: a term won on one of them may come back once, which is harmless.
  const missed: Record<string, string[]> = {};
  for (const id of new Set([...Object.keys(a.missed ?? {}), ...Object.keys(b.missed ?? {})])) {
    const both = [...new Set([...(a.missed?.[id] ?? []), ...(b.missed?.[id] ?? [])])].slice(-MISSED_CAP);
    if (both.length) missed[id] = both;
  }
  if (Object.keys(missed).length) out.missed = missed;
  return out;
}

// ---------- reading saved or imported data ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
const posNum = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const ints = (v: unknown, max: number): number[] | undefined =>
  Array.isArray(v) && v.every((x) => Number.isInteger(x) && x >= 0 && x < max) ? (v as number[]) : undefined;
const strs = (v: unknown): string[] | undefined => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined);

function readTerm(raw: unknown): StudyTerm | undefined {
  if (!isObj(raw)) return undefined;
  const { id, term, meaning, clue, letters, lessonId } = raw;
  if (typeof id !== 'string' || typeof term !== 'string' || typeof meaning !== 'string' || typeof clue !== 'string' || typeof letters !== 'string' || !letters) return undefined;
  return { id, term, meaning, clue, letters, ...(typeof lessonId === 'string' ? { lessonId } : {}) };
}

function readRound(raw: unknown, game: StudyGame): StudyRound | undefined {
  if (!isObj(raw) || typeof raw.courseId !== 'string' || typeof raw.at !== 'string' || !Array.isArray(raw.terms)) return undefined;
  const terms = raw.terms.map(readTerm);
  if (terms.length === 0 || terms.some((t) => !t)) return undefined;
  const out: StudyRound = { courseId: raw.courseId, terms: terms as StudyTerm[], help: raw.help === true, ms: posNum(raw.ms) ?? 0, at: raw.at };
  if (typeof raw.moduleId === 'string') out.moduleId = raw.moduleId;
  if (game === 'memory') {
    const m = isObj(raw.memory) ? raw.memory : undefined;
    const n = terms.length * 2;
    const order = ints(m?.order, n);
    const matched = ints(m?.matched, terms.length);
    const up = ints(m?.up, n);
    if (!order || order.length !== n || new Set(order).size !== n || !matched || !up || up.length > 2) return undefined;
    out.memory = { order, matched, up, moves: count(m?.moves) };
  } else if (game === 'wordsearch') {
    const s = isObj(raw.search) ? raw.search : undefined;
    const size = s?.size;
    if (size !== 10 && size !== 12) return undefined;
    const grid = strs(s?.grid);
    const found = strs(s?.found);
    const placed = Array.isArray(s?.placed) ? s.placed : undefined;
    if (!grid || grid.length !== size * size || !found || !placed) return undefined;
    const spots = placed.map((p) => (isObj(p) && typeof p.id === 'string' && ints(p.cells, size * size)?.length ? { id: p.id, cells: p.cells as number[] } : null));
    if (spots.some((p) => !p)) return undefined;
    out.search = { size, grid, placed: spots as WordSearch['placed'], found };
  } else if (game === 'wordguess') {
    const guesses = strs(raw.guesses) ?? [];
    const len = terms[0]!.letters.length;
    if (guesses.some((g) => [...g].length !== len)) return undefined;
    out.guesses = guesses;
    out.hints = ints(raw.hints, len) ?? [];
  } else {
    out.tried = (strs(raw.tried) ?? []).filter((x) => [...x].length === 1);
  }
  return out;
}

function readStats(raw: unknown, game: StudyGame): StudyStats {
  const s = isObj(raw) ? raw : {};
  const out: StudyStats = { played: count(s.played), won: count(s.won), streak: count(s.streak), bestStreak: count(s.bestStreak) };
  const moves = posNum(s.bestMoves);
  if (moves !== undefined) out.bestMoves = moves;
  const ms = posNum(s.bestMs);
  if (ms !== undefined) out.bestMs = ms;
  const current = readRound(s.current, game);
  if (current) out.current = current;
  return out;
}

export function readStudy(raw: unknown): StudyRecord | undefined {
  if (!isObj(raw)) return undefined;
  const out = emptyStudy();
  for (const g of STUDY_GAMES) out[g] = readStats(raw[g], g);
  if (typeof raw.course === 'string') out.course = raw.course;
  if (typeof raw.module === 'string') out.module = raw.module;
  if (isObj(raw.missed)) {
    const missed: Record<string, string[]> = {};
    for (const [id, list] of Object.entries(raw.missed)) {
      const terms = strs(list)?.slice(-MISSED_CAP);
      if (terms?.length) missed[id] = terms;
    }
    if (Object.keys(missed).length) out.missed = missed;
  }
  return out;
}
