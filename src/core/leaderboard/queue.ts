// Results waiting to go to the leaderboard, and what a player already has when they join.

import type { ChessRecord, SavedGame } from '../types.ts';
import type { ArcadeRecord } from '../arcade.ts';
import { CHESS_SPEEDS, boardDef, validValue } from './boards.ts';

export type Detail = Record<string, string | number>;

export interface LbResult {
  /** Made on the device, so sending the same result twice stores it once. */
  id: string;
  board: string;
  value: number;
  at: string;
  /** What the Recent list shows (opponent, result, change). Results without it only count. */
  detail?: Detail;
}

/** Results kept before joining: only last week's can still matter for a weekly board. */
export const KEEP_DAYS = 8;
export const QUEUE_MAX = 300;
/** Bests whose day is not known count for All time only. */
export const OLD_DATE = '2025-01-01T00:00:00.000Z';

export function resultId(): string {
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/**
 * Adds a result to the queue. Before joining, results older than KEEP_DAYS are dropped; the
 * newest QUEUE_MAX are kept either way. Results a board would refuse are never queued.
 */
export function enqueue(queue: readonly LbResult[], r: LbResult, joined: boolean, now: Date = new Date()): LbResult[] {
  const b = boardDef(r.board);
  if (!b || !validValue(b, r.value)) return [...queue];
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString();
  const all = [...queue.filter((q) => q.id !== r.id), r].filter((q) => joined || q.at >= cutoff);
  return all.slice(-QUEUE_MAX);
}

/** The queue without the results the server has taken. */
export function sent(queue: readonly LbResult[], ids: readonly string[]): LbResult[] {
  const done = new Set(ids);
  return queue.filter((q) => !done.has(q.id));
}

/** The result of a rated game against a bot, or null for games that do not count. */
export function chessResult(g: SavedGame, botName: string, botElo: number): LbResult | null {
  if (!g.rated || g.assisted || !g.result || !g.finishedAt || g.ratingAfter === undefined || !g.ratingPool) return null;
  return {
    id: `game-${g.id}`,
    board: `chess.${g.ratingPool}`,
    value: Math.round(g.ratingAfter),
    at: g.finishedAt,
    detail: { bot: botName, elo: botElo, result: g.result, change: Math.round(g.ratingChange ?? 0) }
  };
}

/**
 * Everything the device already holds when the player joins: current ratings, best results and the
 * rated games of the last week. Ids are fixed, so joining twice adds nothing twice.
 */
export function seedResults(record: ChessRecord, games: readonly SavedGame[], bot: (id: string) => { name: string; elo: number } | undefined, now: Date = new Date()): LbResult[] {
  const out: LbResult[] = [];
  const add = (r: LbResult) => {
    const b = boardDef(r.board);
    if (b && validValue(b, r.value)) out.push(r);
  };
  for (const speed of CHESS_SPEEDS) {
    const r = record.ratings?.[speed];
    if (r && r.games > 0) add({ id: `seed-chess.${speed}`, board: `chess.${speed}`, value: Math.round(r.value), at: r.at });
  }
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString();
  for (const g of games) {
    if (!g.finishedAt || g.finishedAt < cutoff) continue;
    const b = bot(g.botId);
    const r = b ? chessResult(g, b.name, b.elo) : null;
    if (r) add(r);
  }
  const p = record.puzzles;
  if (p?.rating && p.rating.games > 0) add({ id: 'seed-puzzles', board: 'puzzles', value: Math.round(p.rating.value), at: p.rating.at });
  for (const [mode, rush] of Object.entries(p?.rush ?? {})) {
    if (rush && rush.best > 0) add({ id: `seed-rush.${mode}`, board: `rush.${mode}`, value: rush.best, at: rush.at });
  }
  const a: ArcadeRecord | undefined = record.arcade;
  if (a) {
    for (const [level, ms] of Object.entries(a.mines.best)) add({ id: `seed-mines.${level}`, board: `mines.${level}`, value: Math.round(ms ?? 0), at: OLD_DATE });
    for (const [level, ms] of Object.entries(a.sudoku.best)) add({ id: `seed-sudoku.${level}`, board: `sudoku.${level}`, value: Math.round(ms ?? 0), at: OLD_DATE });
    if (a.g2048.best > 0) add({ id: 'seed-2048', board: '2048', value: a.g2048.best, at: OLD_DATE });
    const fiveWins = Object.values(a.five?.stats ?? {}).reduce((sum, s) => sum + (s?.won ?? 0), 0);
    if (fiveWins > 0) add({ id: 'seed-five', board: 'five', value: fiveWins, at: OLD_DATE });
  }
  return out;
}

/** The numbers a public profile shows. Courses, notes and study progress are never part of it. */
export interface PublicStats {
  chess: { games: number; won: number; lost: number; drawn: number };
  puzzles: { solved: number; failed: number };
  mines: { played: number; cleared: number };
  sudoku: { solved: number };
  g2048: { games: number; bestTile: number };
  five: { played: number; won: number; bestStreak: number };
  study: { played: number; won: number };
}

export function publicStats(record: ChessRecord, games: readonly SavedGame[]): PublicStats {
  const vsBots = games.filter((g) => g.result && g.botId !== 'friend');
  const a = record.arcade;
  const sum = (o: Partial<Record<string, number>> | undefined) => Object.values(o ?? {}).reduce<number>((s, v) => s + (v ?? 0), 0);
  const five = Object.values(a?.five?.stats ?? {});
  const study = a?.study ? [a.study.memory, a.study.wordsearch, a.study.wordguess, a.study.hangman] : [];
  return {
    chess: {
      games: vsBots.length,
      won: vsBots.filter((g) => g.result === 'won').length,
      lost: vsBots.filter((g) => g.result === 'lost').length,
      drawn: vsBots.filter((g) => g.result === 'draw').length
    },
    puzzles: { solved: record.puzzles?.solved ?? 0, failed: record.puzzles?.failed ?? 0 },
    mines: { played: a?.mines.played ?? 0, cleared: sum(a?.mines.cleared) },
    sudoku: { solved: sum(a?.sudoku.solved) },
    g2048: { games: a?.g2048.games ?? 0, bestTile: a?.g2048.bestTile ?? 0 },
    five: { played: five.reduce((s, f) => s + (f?.played ?? 0), 0), won: five.reduce((s, f) => s + (f?.won ?? 0), 0), bestStreak: Math.max(0, ...five.map((f) => f?.bestStreak ?? 0)) },
    study: { played: study.reduce((s, x) => s + (x?.played ?? 0), 0), won: study.reduce((s, x) => s + (x?.won ?? 0), 0) }
  };
}
