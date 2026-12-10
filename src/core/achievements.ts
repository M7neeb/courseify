// Achievements for chess and the other games. They are worked out from what is already saved (games, puzzle progress,
// endgames), so they can never disagree with it; only the date each was first earned is stored.
// Games played with help mode on never count.

import { BOTS, botById, botGroup, type BotGroup } from './bots.ts';
import { ENDGAMES } from './endgames.ts';
import type { ChessRecord, PuzzleRecord, SavedGame } from './types.ts';
import { IRON_PICK, STONE_PICK, WOOD_PICK } from './blocky/items.ts';

/** The botId of a pass and play game. */
export const FRIEND = 'friend';

export type AchievementCategory = 'bots' | 'wins' | 'review' | 'puzzles' | 'rush' | 'daily' | 'more' | 'mines' | 'sudoku' | 'g2048' | 'study' | 'five' | 'blocky';
export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategory[] = ['bots', 'wins', 'review', 'puzzles', 'rush', 'daily', 'more', 'mines', 'sudoku', 'g2048', 'study', 'five', 'blocky'];

export interface Achievement {
  id: string;
  category: AchievementCategory;
  /** 1 bronze, 2 silver, 3 gold. */
  tier: 1 | 2 | 3;
}

const a = (id: string, category: AchievementCategory, tier: 1 | 2 | 3): Achievement => ({ id, category, tier });

export const ACHIEVEMENTS: readonly Achievement[] = [
  a('beat-500', 'bots', 1),
  a('beat-1000', 'bots', 1),
  a('beat-1500', 'bots', 2),
  a('beat-2000', 'bots', 3),
  a('beat-2500', 'bots', 3),
  a('group-beginner', 'bots', 1),
  a('group-intermediate', 'bots', 2),
  a('group-advanced', 'bots', 3),
  a('group-master', 'bots', 3),
  a('first-win', 'wins', 1),
  a('wins-10', 'wins', 1),
  a('wins-50', 'wins', 2),
  a('wins-100', 'wins', 3),
  a('quick-win', 'wins', 2),
  a('win-time', 'wins', 1),
  a('win-black', 'wins', 1),
  a('first-brilliant', 'review', 2),
  a('brilliants-10', 'review', 3),
  a('accuracy-90', 'review', 3),
  a('puzzle-1000', 'puzzles', 1),
  a('puzzle-1500', 'puzzles', 2),
  a('puzzle-2000', 'puzzles', 3),
  a('puzzles-100', 'puzzles', 1),
  a('puzzles-500', 'puzzles', 2),
  a('rush-15', 'rush', 1),
  a('rush-25', 'rush', 2),
  a('rush-35', 'rush', 3),
  a('daily-7', 'daily', 1),
  a('daily-30', 'daily', 3),
  a('friend-game', 'more', 1),
  a('endgames-all', 'more', 2),
  a('mines-easy', 'mines', 1),
  a('mines-medium', 'mines', 2),
  a('mines-hard', 'mines', 3),
  a('sudoku-first', 'sudoku', 1),
  a('sudoku-hard', 'sudoku', 2),
  a('sudoku-expert', 'sudoku', 3),
  a('tile-512', 'g2048', 1),
  a('tile-2048', 'g2048', 2),
  a('tile-4096', 'g2048', 3),
  a('memory-first', 'study', 1),
  a('words-first', 'study', 1),
  a('guess-streak-5', 'study', 2),
  a('hangman-10', 'study', 2),
  a('five-first', 'five', 1),
  a('five-week', 'five', 2),
  a('blocky-tool', 'blocky', 1),
  a('blocky-iron', 'blocky', 2),
  a('blocky-night', 'blocky', 1),
  a('blocky-gloom', 'blocky', 2)
];

const KNOWN = new Set(ACHIEVEMENTS.map((x) => x.id));

/** What the achievements need from a game review: the kind of each move, and the accuracy. */
export interface ReviewSummary {
  moves: readonly { color: 'w' | 'b'; kind: string }[];
  accuracy: { w: number; b: number };
}

/** A game that counts: against a bot, finished, help mode off. */
function counts(g: SavedGame): boolean {
  return g.botId !== FRIEND && !!g.result && !g.assist;
}

function dayAfter(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The most daily puzzles ever solved on days in a row. */
export function longestDailyRun(daily: PuzzleRecord['daily']): number {
  const solved = Object.keys(daily).filter((d) => daily[d] === 'solved').sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const day of solved) {
    run = prev && dayAfter(prev) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

/**
 * Every achievement the saved data earns. `reviewOf` gives a finished game's review, or null
 * when the game has not been reviewed; without it the review achievements are skipped.
 */
export function earnedAchievements(
  games: readonly SavedGame[],
  record: ChessRecord,
  reviewOf?: (g: SavedGame) => ReviewSummary | null
): Set<string> {
  const out = new Set<string>();
  const wins = games.filter((g) => counts(g) && g.result === 'won');
  const beaten = new Set(wins.map((g) => g.botId));
  const best = Math.max(0, ...wins.map((g) => botById(g.botId)?.elo ?? 0));
  for (const elo of [500, 1000, 1500, 2000, 2500]) if (best >= elo) out.add(`beat-${elo}`);
  for (const group of ['beginner', 'intermediate', 'advanced', 'master'] as BotGroup[]) {
    const bots = BOTS.filter((b) => botGroup(b) === group);
    if (bots.length > 0 && bots.every((b) => beaten.has(b.id))) out.add(`group-${group}`);
  }
  for (const [n, id] of [[1, 'first-win'], [10, 'wins-10'], [50, 'wins-50'], [100, 'wins-100']] as const) if (wins.length >= n) out.add(id);
  if (wins.some((g) => Math.ceil(g.moves.length / 2) < 20)) out.add('quick-win');
  if (wins.some((g) => g.reason === 'timeout')) out.add('win-time');
  if (wins.some((g) => g.color === 'b')) out.add('win-black');

  if (reviewOf) {
    let brilliants = 0;
    for (const g of games) {
      if (!counts(g)) continue;
      const r = reviewOf(g);
      if (!r) continue;
      brilliants += r.moves.filter((m) => m.color === g.color && m.kind === 'brilliant').length;
      // A game needs some length before its accuracy means much.
      if (g.moves.length >= 30 && r.accuracy[g.color] >= 90) out.add('accuracy-90');
    }
    if (brilliants >= 1) out.add('first-brilliant');
    if (brilliants >= 10) out.add('brilliants-10');
  }

  const p = record.puzzles;
  if (p) {
    const peak = p.rating?.peak ?? 0;
    for (const r of [1000, 1500, 2000]) if (peak >= r) out.add(`puzzle-${r}`);
    if (p.solved >= 100) out.add('puzzles-100');
    if (p.solved >= 500) out.add('puzzles-500');
    const rush = Math.max(0, ...Object.values(p.rush).map((r) => r?.best ?? 0));
    for (const s of [15, 25, 35]) if (rush >= s) out.add(`rush-${s}`);
    const run = longestDailyRun(p.daily);
    if (run >= 7) out.add('daily-7');
    if (run >= 30) out.add('daily-30');
  }

  if (games.some((g) => g.botId === FRIEND && !!g.result)) out.add('friend-game');
  if (ENDGAMES.every((d) => record.endgames[d.id]?.done)) out.add('endgames-all');

  // The other games keep only help-free results in these counts, so help never earns these.
  const arc = record.arcade;
  if (arc) {
    for (const level of ['easy', 'medium', 'hard'] as const) if ((arc.mines.cleared[level] ?? 0) > 0) out.add(`mines-${level}`);
    const solved = arc.sudoku.solved;
    if (Object.values(solved).some((n) => (n ?? 0) > 0)) out.add('sudoku-first');
    if ((solved.hard ?? 0) > 0 || (solved.expert ?? 0) > 0) out.add('sudoku-hard');
    if ((solved.expert ?? 0) > 0) out.add('sudoku-expert');
    for (const tile of [512, 2048, 4096]) if (arc.g2048.bestTile >= tile) out.add(`tile-${tile}`);
    const st = arc.study;
    if (st) {
      if (st.memory.won > 0) out.add('memory-first');
      if (st.wordsearch.won > 0) out.add('words-first');
      if (st.wordguess.bestStreak >= 5) out.add('guess-streak-5');
      if (st.hangman.won >= 10) out.add('hangman-10');
    }
    const five = arc.five;
    if (five) {
      if (five.stats.en.won + five.stats.de.won > 0) out.add('five-first');
      if (Math.max(five.stats.en.bestStreak, five.stats.de.bestStreak) >= 7) out.add('five-week');
    }
    for (const w of arc.blocky?.worlds ?? []) {
      const made = w.survival?.made ?? [];
      if (made.some((id) => id === WOOD_PICK || id === STONE_PICK || id === IRON_PICK)) out.add('blocky-tool');
      if (made.includes(IRON_PICK)) out.add('blocky-iron');
      if (w.survival?.feats.includes('slept')) out.add('blocky-night');
      if (w.survival?.feats.includes('gloom')) out.add('blocky-gloom');
    }
  }
  return out;
}

/** Dates the achievements earned for the first time; `fresh` lists those, for the pop-up. */
export function unlock(stored: Record<string, string> | undefined, earned: Set<string>, at: string): { next: Record<string, string>; fresh: string[] } {
  const next = { ...(stored ?? {}) };
  const fresh: string[] = [];
  for (const id of ACHIEVEMENTS.map((x) => x.id)) {
    if (earned.has(id) && !next[id]) {
      next[id] = at;
      fresh.push(id);
    }
  }
  return { next, fresh };
}

export function mergeAchievements(a: Record<string, string> | undefined, b: Record<string, string> | undefined): Record<string, string> | undefined {
  if (!a || !b) return a ?? b;
  const out = { ...a };
  for (const [id, at] of Object.entries(b)) if (!out[id] || at < out[id]) out[id] = at;
  return out;
}

export function readAchievements(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [id, at] of Object.entries(raw as Record<string, unknown>)) if (KNOWN.has(id) && typeof at === 'string') out[id] = at;
  return out;
}
