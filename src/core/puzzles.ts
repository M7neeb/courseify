// Rated puzzles, Puzzle Rush and the daily puzzle. The puzzles come from the Lichess puzzle
// database (CC0) and ship with the app; see scripts/build-puzzles.py.
import { Chess } from 'chess.js';
import { dayKey as localDayKey } from './activity.ts';
import { currentRd, glicko, mergePool, readPool, startingRating } from './rating.ts';
import type { PoolRating, PuzzleRecord, RushMode } from './types.ts';

export interface Puzzle {
  id: string;
  /** The position before the opponent's move that sets the puzzle up. */
  fen: string;
  /** UCI moves: the opponent's set-up move, then the player, the reply, the player, ... */
  moves: string[];
  rating: number;
  themes: string[];
}

export const FILTER_THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'endgame'] as const;
export type FilterTheme = (typeof FILTER_THEMES)[number];
export const RUSH_MODES: readonly RushMode[] = ['three', 'five', 'survival'];
/** How sure the puzzle ratings are: Lichess only keeps puzzles whose rating has settled. */
const PUZZLE_RD = 75;
const HISTORY_MAX = 300;

/** The bundled file: theme names once, then [id, fen, "uci uci ...", rating, theme indexes]. */
export function readPuzzleSet(raw: unknown): Puzzle[] {
  if (!raw || typeof raw !== 'object') return [];
  const { themes, puzzles } = raw as { themes?: unknown; puzzles?: unknown };
  if (!Array.isArray(themes) || !Array.isArray(puzzles)) return [];
  const out: Puzzle[] = [];
  for (const row of puzzles) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const [id, fen, moves, rating, kept] = row as [unknown, unknown, unknown, unknown, unknown];
    if (typeof id !== 'string' || typeof fen !== 'string' || typeof moves !== 'string' || typeof rating !== 'number') continue;
    const names = Array.isArray(kept) ? kept.map((i) => themes[i as number]).filter((t): t is string => typeof t === 'string') : [];
    out.push({ id, fen, moves: moves.split(' '), rating, themes: names });
  }
  return out;
}

/** The puzzle as the player meets it: the set-up move is played, the rest is theirs to find. */
export function puzzleStart(p: Puzzle): { before: string; setup: string; fen: string; solution: string[] } {
  const game = new Chess(p.fen);
  const setup = p.moves[0] ?? '';
  game.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] });
  return { before: p.fen, setup, fen: game.fen(), solution: p.moves.slice(1) };
}

/** Candidates closest to a target rating, widening the window until something is found. */
function near(pool: Puzzle[], target: number, random: () => number): Puzzle | undefined {
  for (const width of [100, 200, 400, 800]) {
    const hits = pool.filter((p) => Math.abs(p.rating - target) <= width);
    if (hits.length > 0) return hits[Math.floor(random() * hits.length)];
  }
  return pool[Math.floor(random() * pool.length)];
}

/** The next rated puzzle: unseen, in the theme, close to the player's rating. */
export function pickPuzzle(
  set: Puzzle[],
  opts: { rating: number; theme?: string; seen: PuzzleRecord['seen']; random?: () => number }
): Puzzle | undefined {
  const random = opts.random ?? Math.random;
  const inTheme = opts.theme ? set.filter((p) => p.themes.includes(opts.theme as string)) : set;
  const fresh = inTheme.filter((p) => !opts.seen[p.id]);
  return near(fresh.length > 0 ? fresh : inTheme, opts.rating, random);
}

/** The rating Puzzle Rush aims at for its nth puzzle (counting from 0). */
export function rushTarget(index: number): number {
  return 500 + 45 * index;
}

export function pickRush(set: Puzzle[], index: number, used: Set<string>, random: () => number = Math.random): Puzzle {
  const unused = set.filter((p) => !used.has(p.id));
  // A very long run can use up the set: repeats are better than a run that stops working.
  const pool = unused.length > 0 ? unused : set;
  const target = rushTarget(index);
  for (const width of [60, 150, 300]) {
    const hits = pool.filter((p) => Math.abs(p.rating - target) <= width);
    if (hits.length > 0) return hits[Math.floor(random() * hits.length)] as Puzzle;
  }
  // Past the hardest puzzles: the strongest ones left.
  return [...pool].sort((a, b) => b.rating - a.rating)[Math.floor(random() * Math.min(20, pool.length))] as Puzzle;
}

/** The player's calendar day, so the daily puzzle turns over at their midnight, not at UTC's. */
export function dayKey(date: Date = new Date()): string {
  return localDayKey(date);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The same puzzle for everyone on a given day, from the middle of the range. */
export function dailyPuzzle(set: Puzzle[], day: string): Puzzle {
  const pool = set.filter((p) => p.rating >= 1000 && p.rating < 1900).sort((a, b) => (a.id < b.id ? -1 : 1));
  const from = pool.length > 0 ? pool : set;
  return from[hash(day) % from.length] as Puzzle;
}

function dayBefore(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Days solved in a row, ending today, or yesterday while today's puzzle is still open. */
export function dailyStreak(days: PuzzleRecord['daily'], today: string): number {
  let day = days[today] ? today : dayBefore(today);
  let streak = 0;
  while (days[day] === 'solved') {
    streak += 1;
    day = dayBefore(day);
  }
  return streak;
}

export function emptyPuzzles(): PuzzleRecord {
  return { solved: 0, failed: 0, seen: {}, rush: {}, daily: {} };
}

/** The record after one puzzle. Only rated puzzles move the rating. */
export function applyPuzzle(
  record: PuzzleRecord | undefined,
  puzzle: Puzzle,
  solved: boolean,
  rated: boolean,
  at: string
): { next: PuzzleRecord; change: number } {
  const base = record ?? emptyPuzzles();
  const next: PuzzleRecord = {
    ...base,
    solved: base.solved + (solved ? 1 : 0),
    failed: base.failed + (solved ? 0 : 1),
    seen: { ...base.seen, [puzzle.id]: { ok: solved, at } }
  };
  if (!rated) return { next, change: 0 };
  const r: PoolRating = base.rating ?? startingRating({}, at);
  const stepped = glicko({ value: r.value, rd: currentRd(r, new Date(at)) }, { value: puzzle.rating, rd: PUZZLE_RD }, solved ? 1 : 0);
  const value = Math.max(100, Math.round(stepped.value));
  next.rating = {
    value,
    rd: Math.round(stepped.rd * 10) / 10,
    games: r.games + 1,
    peak: Math.max(r.peak, value),
    won: r.won + (solved ? 1 : 0),
    lost: r.lost + (solved ? 0 : 1),
    drawn: 0,
    at,
    history: [...r.history, { at, value }].slice(-HISTORY_MAX)
  };
  return { next, change: value - Math.round(r.value) };
}

export function recordRush(record: PuzzleRecord | undefined, mode: RushMode, score: number, at: string): PuzzleRecord {
  const base = record ?? emptyPuzzles();
  const old = base.rush[mode];
  const best = !old || score > old.best ? { best: score, at } : { best: old.best, at: old.at };
  return { ...base, rush: { ...base.rush, [mode]: { ...best, runs: (old?.runs ?? 0) + 1 } } };
}

/** The first try of a day is the one that counts. */
export function recordDaily(record: PuzzleRecord | undefined, day: string, result: 'solved' | 'failed'): PuzzleRecord {
  const base = record ?? emptyPuzzles();
  if (base.daily[day]) return base;
  return { ...base, daily: { ...base.daily, [day]: result } };
}

/** Two devices' puzzle records. */
export function mergePuzzles(a: PuzzleRecord | undefined, b: PuzzleRecord | undefined): PuzzleRecord | undefined {
  if (!a || !b) return a ?? b;
  const seen = { ...a.seen };
  for (const [id, s] of Object.entries(b.seen)) {
    const old = seen[id];
    if (!old || s.at > old.at) seen[id] = s;
  }
  const rush: PuzzleRecord['rush'] = {};
  for (const mode of RUSH_MODES) {
    const x = a.rush[mode];
    const y = b.rush[mode];
    if (!x || !y) {
      const one = x ?? y;
      if (one) rush[mode] = one;
      continue;
    }
    const top = y.best > x.best ? y : x;
    rush[mode] = { best: top.best, at: top.at, runs: Math.max(x.runs, y.runs) };
  }
  const daily = { ...a.daily };
  for (const [day, result] of Object.entries(b.daily)) {
    // Only the first try of the day counts, and a failed one is never a second try.
    if (!daily[day] || result === 'failed') daily[day] = result;
  }
  const out: PuzzleRecord = { solved: Math.max(a.solved, b.solved), failed: Math.max(a.failed, b.failed), seen, rush, daily };
  const rating = mergePool(a.rating, b.rating);
  if (rating) out.rating = rating;
  return out;
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** A stored or imported puzzle record, checked field by field. */
export function readPuzzleRecord(raw: unknown): PuzzleRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out = emptyPuzzles();
  if (isCount(o.solved)) out.solved = o.solved;
  if (isCount(o.failed)) out.failed = o.failed;
  if (o.seen && typeof o.seen === 'object') {
    for (const [id, s] of Object.entries(o.seen as Record<string, unknown>)) {
      const v = s as { ok?: unknown; at?: unknown } | null;
      if (v && typeof v === 'object' && typeof v.ok === 'boolean' && typeof v.at === 'string') out.seen[id] = { ok: v.ok, at: v.at };
    }
  }
  if (o.rush && typeof o.rush === 'object') {
    for (const mode of RUSH_MODES) {
      const v = (o.rush as Record<string, unknown>)[mode] as { best?: unknown; at?: unknown; runs?: unknown } | undefined;
      if (v && typeof v === 'object' && isCount(v.best)) {
        out.rush[mode] = { best: v.best, at: typeof v.at === 'string' ? v.at : new Date(0).toISOString(), runs: isCount(v.runs) ? v.runs : 1 };
      }
    }
  }
  if (o.daily && typeof o.daily === 'object') {
    for (const [day, result] of Object.entries(o.daily as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && (result === 'solved' || result === 'failed')) out.daily[day] = result;
    }
  }
  const rating = readPool(o.rating);
  if (rating) out.rating = rating;
  return out;
}
