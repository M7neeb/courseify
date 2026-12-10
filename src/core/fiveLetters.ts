// Five letters: guess an everyday five-letter word in six tries, in English or German. One daily
// word that is the same on every device, plus endless practice words. The word lists are built by
// scripts/build-words.mjs and loaded only when the game opens.

import { previousDay } from './activity.ts';
import { GUESS_TRIES, markGuess } from './studyGames.ts';

export const FIVE_LANGS = ['en', 'de'] as const;
export type FiveLang = (typeof FIVE_LANGS)[number];
export const WORD_LENGTH = 5;

export interface WordList {
  /** Possible answers in a fixed shuffled order: day N's word is answers[N % length]. */
  answers: string[];
  /** Every word accepted as a guess (answers included). */
  accepted: Set<string>;
}

/** The raw file: answers plus the other accepted guesses run together, five letters each. */
export interface WordFile {
  answers: string[];
  guesses: string;
}

export function wordList(file: WordFile): WordList {
  const accepted = new Set(file.answers);
  const extra = [...file.guesses];
  for (let i = 0; i + WORD_LENGTH <= extra.length; i += WORD_LENGTH) accepted.add(extra.slice(i, i + WORD_LENGTH).join(''));
  return { answers: file.answers, accepted };
}

const lists = new Map<FiveLang, Promise<WordList>>();

export function loadWords(lang: FiveLang): Promise<WordList> {
  let list = lists.get(lang);
  if (!list) {
    const file = lang === 'de' ? import('../assets/words/five-de.json') : import('../assets/words/five-en.json');
    list = file.then((m) => wordList(m.default as WordFile));
    lists.set(lang, list);
  }
  return list;
}

/** Typed letters in the form the lists use: upper case, ß as SS. */
export function normalizeWord(word: string): string {
  return word.replace(/ß/g, 'ss').toLocaleUpperCase('de-DE');
}

/** Days since 1 January 2026 for a local day key (YYYY-MM-DD). */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 86_400_000);
}

export function dailyWord(list: WordList, day: string): string {
  const n = list.answers.length;
  return list.answers[((dayNumber(day) % n) + n) % n]!;
}

// ---------- saved state ----------

export interface FiveRound {
  lang: FiveLang;
  answer: string;
  guesses: string[];
  /** Set for the daily word. */
  day?: string;
  at: string;
}

export interface FiveStats {
  played: number;
  won: number;
  /** Daily words solved on consecutive days, ending on lastWin. */
  streak: number;
  bestStreak: number;
  /** Daily words solved on try 1..6. */
  tries: number[];
  lastWin?: string;
}

export interface FiveRecord {
  /** Daily stats per language. */
  stats: Record<FiveLang, FiveStats>;
  /** Today's (or the last played) daily word per language. */
  daily: Partial<Record<FiveLang, FiveRound>>;
  practice?: FiveRound;
  practicePlayed: number;
  practiceWon: number;
  lang?: FiveLang;
}

const emptyStats = (): FiveStats => ({ played: 0, won: 0, streak: 0, bestStreak: 0, tries: Array(GUESS_TRIES).fill(0) });

export function emptyFive(): FiveRecord {
  return { stats: { en: emptyStats(), de: emptyStats() }, daily: {}, practicePlayed: 0, practiceWon: 0 };
}

export const isWon = (r: FiveRound) => r.guesses.at(-1) === r.answer;
export const isOver = (r: FiveRound) => isWon(r) || r.guesses.length >= GUESS_TRIES;

/** The streak as it stands today: it lapses once a day goes by without a solved daily word. */
export function liveStreak(s: FiveStats, today: string): number {
  return s.lastWin === today || s.lastWin === previousDay(today) ? s.streak : 0;
}

/** A finished round, counted once. Daily rounds feed the streak; practice rounds only the counts. */
export function recordFive(r: FiveRecord, round: FiveRound): FiveRecord {
  const won = isWon(round);
  if (!round.day) {
    const next = { ...r, practicePlayed: r.practicePlayed + 1, practiceWon: r.practiceWon + (won ? 1 : 0) };
    delete next.practice;
    return next;
  }
  const old = r.stats[round.lang];
  const s: FiveStats = { ...old, tries: [...old.tries], played: old.played + 1 };
  if (won) {
    s.won += 1;
    s.tries[round.guesses.length - 1] = (s.tries[round.guesses.length - 1] ?? 0) + 1;
    s.streak = s.lastWin === previousDay(round.day) ? s.streak + 1 : 1;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.lastWin = round.day;
  } else {
    s.streak = 0;
  }
  return { ...r, stats: { ...r.stats, [round.lang]: s }, daily: { ...r.daily, [round.lang]: round } };
}

/** One guess checked against the list: what is wrong with it, or nothing. */
export function checkGuess(list: WordList, guess: string): 'short' | 'unknown' | null {
  if ([...guess].length !== WORD_LENGTH) return 'short';
  return list.accepted.has(guess) ? null : 'unknown';
}

export { markGuess };

// ---------- merging and reading ----------

function mergeStats(a: FiveStats, b: FiveStats): FiveStats {
  const lead = b.played > a.played || (b.played === a.played && (b.lastWin ?? '') > (a.lastWin ?? '')) ? b : a;
  return {
    played: Math.max(a.played, b.played),
    won: Math.max(a.won, b.won),
    streak: lead.streak,
    bestStreak: Math.max(a.bestStreak, b.bestStreak),
    tries: a.tries.map((n, i) => Math.max(n, b.tries[i] ?? 0)),
    ...(lead.lastWin ? { lastWin: lead.lastWin } : {})
  };
}

/** The same daily word played on two devices: the one further along wins. */
function mergeRound(a: FiveRound | undefined, b: FiveRound | undefined): FiveRound | undefined {
  if (!a || !b) return a ?? b;
  if ((a.day ?? '') !== (b.day ?? '')) return (a.day ?? '') > (b.day ?? '') ? a : b;
  if (a.guesses.length !== b.guesses.length) return a.guesses.length > b.guesses.length ? a : b;
  return a.at >= b.at ? a : b;
}

export function mergeFive(a: FiveRecord | undefined, b: FiveRecord | undefined): FiveRecord | undefined {
  if (!a || !b) return a ?? b;
  const out: FiveRecord = {
    stats: { en: mergeStats(a.stats.en, b.stats.en), de: mergeStats(a.stats.de, b.stats.de) },
    daily: {},
    practicePlayed: Math.max(a.practicePlayed, b.practicePlayed),
    practiceWon: Math.max(a.practiceWon, b.practiceWon)
  };
  for (const lang of FIVE_LANGS) {
    const d = mergeRound(a.daily[lang], b.daily[lang]);
    if (d) out.daily[lang] = d;
  }
  const p = a.practice && b.practice ? (a.practice.at >= b.practice.at ? a.practice : b.practice) : (a.practice ?? b.practice);
  if (p) out.practice = p;
  const lang = b.lang ?? a.lang;
  if (lang) out.lang = lang;
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
const isLang = (v: unknown): v is FiveLang => FIVE_LANGS.includes(v as FiveLang);
const isWord = (v: unknown): v is string => typeof v === 'string' && /^[A-ZÄÖÜ]{5}$/.test(v);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function readRound(raw: unknown): FiveRound | undefined {
  if (!isObj(raw) || !isLang(raw.lang) || !isWord(raw.answer) || typeof raw.at !== 'string') return undefined;
  if (!Array.isArray(raw.guesses) || raw.guesses.length > GUESS_TRIES || !raw.guesses.every(isWord)) return undefined;
  const out: FiveRound = { lang: raw.lang, answer: raw.answer, guesses: raw.guesses as string[], at: raw.at };
  if (raw.day !== undefined) {
    if (!isDay(raw.day)) return undefined;
    out.day = raw.day;
  }
  return out;
}

function readStats(raw: unknown): FiveStats {
  const s = emptyStats();
  if (!isObj(raw)) return s;
  s.played = count(raw.played);
  s.won = Math.min(count(raw.won), s.played);
  s.streak = count(raw.streak);
  s.bestStreak = Math.max(count(raw.bestStreak), s.streak);
  if (Array.isArray(raw.tries)) s.tries = s.tries.map((_, i) => count((raw.tries as unknown[])[i]));
  if (isDay(raw.lastWin)) s.lastWin = raw.lastWin;
  return s;
}

export function readFive(raw: unknown): FiveRecord | undefined {
  if (!isObj(raw)) return undefined;
  const out = emptyFive();
  const stats = isObj(raw.stats) ? raw.stats : {};
  const daily = isObj(raw.daily) ? raw.daily : {};
  for (const lang of FIVE_LANGS) {
    out.stats[lang] = readStats(stats[lang]);
    const d = readRound(daily[lang]);
    if (d?.day && d.lang === lang) out.daily[lang] = d;
  }
  const p = readRound(raw.practice);
  if (p && !p.day) out.practice = p;
  out.practicePlayed = count(raw.practicePlayed);
  out.practiceWon = Math.min(count(raw.practiceWon), out.practicePlayed);
  if (isLang(raw.lang)) out.lang = raw.lang;
  return out;
}
