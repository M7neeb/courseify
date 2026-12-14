// Names and number formats for the leaderboard's boards, in the app's language.

import { t } from '../../i18n/i18n.ts';
import { formatTime } from '../../core/arcade.ts';
import { ALL_CHESS, boardDef, boardsOf, type BoardGroup } from '../../core/leaderboard/boards.ts';

const MODE_KEYS: Record<BoardGroup, (mode: string) => string> = {
  chess: (m) => `rating.pool.${m}`,
  puzzles: () => 'puzzles.rating',
  rush: (m) => `rush.mode.${m}`,
  mines: (m) => `mines.level.${m}`,
  sudoku: (m) => `sudoku.level.${m}`,
  '2048': () => 'g2048.title',
  five: () => 'five.title',
  study: (m) => ({ memory: 'memory.title', wordsearch: 'words.title', wordguess: 'guess.title', hangman: 'hangman.title' })[m] ?? m
};

const GROUP_KEYS: Record<BoardGroup, string> = {
  chess: 'games.chess.title',
  puzzles: 'lb.group.puzzles',
  rush: 'rush.title',
  mines: 'mines.title',
  sudoku: 'sudoku.title',
  '2048': 'g2048.title',
  five: 'five.title',
  study: 'study.title'
};

export const groupName = (g: BoardGroup): string => t(GROUP_KEYS[g]);

/** The board's own name inside its group ("Rapid", "Hard"), or the group's name for a single board. */
export function modeName(board: string): string {
  if (board === ALL_CHESS) return t('lb.allChess');
  const def = boardDef(board);
  if (!def) return board;
  return def.mode ? t(MODE_KEYS[def.group](def.mode)) : groupName(def.group);
}

/** Group and mode together ("Minesweeper · Hard"), for lists that mix games. */
export function fullName(board: string): string {
  if (board === ALL_CHESS) return t('lb.allChess');
  const def = boardDef(board);
  if (!def) return board;
  return def.mode && boardsOf(def.group).length > 1 ? `${groupName(def.group)} · ${modeName(board)}` : groupName(def.group);
}

export function formatValue(board: string, value: number): string {
  const def = boardDef(board);
  if (def?.kind === 'low') return formatTime(value);
  if (def?.kind === 'count') return t(value === 1 ? 'lb.wins.one' : 'lb.wins', { n: value });
  return value.toLocaleString(undefined, { useGrouping: def?.group === '2048' });
}

/** What the board ranks by, in one sentence. */
export function aboutBoard(board: string): string {
  if (board === ALL_CHESS) return t('lb.about.allChess');
  const def = boardDef(board);
  if (!def) return '';
  if (def.group === 'study') return t('lb.about.study');
  if (def.group === 'puzzles') return t('lb.about.puzzles');
  return t(`lb.about.${def.kind}`);
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

export function initials(name: string): string {
  return name
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('')
    .toLocaleUpperCase();
}

export function shortDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

/** "today", "yesterday", "3 days ago", or a date further back. */
export function whenAgo(iso: string, lang: string, now = new Date()): string {
  const day = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  const days = day(now) - day(new Date(iso));
  if (days <= 0) return t('lb.today');
  if (days === 1) return t('lb.yesterday');
  if (days < 7) return t('lb.daysAgo', { n: days });
  return shortDate(iso, lang);
}
