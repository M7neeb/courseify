// The public leaderboard's boards. Shared by the app and the server, so it imports nothing.

/**
 * How a board ranks its players:
 * rating: the latest value (higher is better); this week = players who played this week.
 * high: the best value. low: the best (lowest) value, a time in ms. count: values added up (wins).
 */
export type BoardKind = 'rating' | 'high' | 'low' | 'count';

export type BoardGroup = 'chess' | 'puzzles' | 'rush' | 'mines' | 'sudoku' | '2048' | 'five' | 'study';

export interface BoardDef {
  id: string;
  group: BoardGroup;
  /** The mode inside the group (a chess speed, a level, a Rush mode, a study game). */
  mode?: string;
  kind: BoardKind;
  /** The lowest and highest value a result may have. */
  min: number;
  max: number;
}

const DAY = 86_400_000;

const def = (group: BoardGroup, mode: string | undefined, kind: BoardKind, min: number, max: number): BoardDef => ({
  id: mode ? `${group}.${mode}` : group,
  group,
  ...(mode ? { mode } : {}),
  kind,
  min,
  max
});

export const CHESS_SPEEDS = ['bullet', 'blitz', 'rapid', 'untimed'] as const;

export const BOARDS: readonly BoardDef[] = [
  ...CHESS_SPEEDS.map((s) => def('chess', s, 'rating', 100, 4000)),
  def('puzzles', undefined, 'rating', 100, 4000),
  ...['three', 'five', 'survival'].map((m) => def('rush', m, 'high', 1, 1000)),
  ...['easy', 'medium', 'hard'].map((m) => def('mines', m, 'low', 500, DAY)),
  ...['easy', 'medium', 'hard', 'expert'].map((m) => def('sudoku', m, 'low', 5000, DAY)),
  def('2048', undefined, 'high', 4, 100_000_000),
  def('five', undefined, 'count', 1, 100_000),
  ...['memory', 'wordsearch', 'wordguess', 'hangman'].map((m) => def('study', m, 'count', 1, 100_000))
];

/** Every player's best chess rating over the four speeds. Read-only: results go to a speed's board. */
export const ALL_CHESS = 'chess';

export const GROUPS: readonly BoardGroup[] = ['chess', 'puzzles', 'rush', 'mines', 'sudoku', '2048', 'five', 'study'];

export function boardDef(id: string): BoardDef | undefined {
  return BOARDS.find((b) => b.id === id);
}

/** A board that can be looked at: a real one or the whole-chess one. */
export function isViewable(id: string): boolean {
  return id === ALL_CHESS || BOARDS.some((b) => b.id === id);
}

export function boardsOf(group: BoardGroup): BoardDef[] {
  return BOARDS.filter((b) => b.group === group);
}

/** Lower is better only for times. */
export const lowerIsBetter = (id: string): boolean => boardDef(id)?.kind === 'low';

/** The week starts on Monday at 00:00 UTC. */
export function weekStart(now: Date = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * DAY).toISOString();
}

/** A result value the board accepts: a whole number in its range. */
export function validValue(b: BoardDef, value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= b.min && value <= b.max;
}
