// What Minesweeper, Sudoku and 2048 keep: best results, counts, and each game's unfinished board so
// it can be picked up again. Help-mode games never set a best result.

import { mergeFive, readFive, type FiveRecord } from './fiveLetters.ts';
import { mergeBlocky, readBlocky, type BlockyRecord } from './blocky/save.ts';
import { MINES_LEVELS, type MinesBoard, type MinesLevel } from './minesweeper.ts';
import { SUDOKU_LEVELS, type SudokuLevel } from './sudoku.ts';
import { mergeStudy, readStudy, type StudyRecord } from './studyRecord.ts';
import { mergeDaily, readDaily, type CourseDaily } from './dailyChallenge.ts';
import { mergeBoss, readBoss, type BossRecord } from './boss.ts';

export interface MinesSave {
  level: MinesLevel;
  board: MinesBoard;
  /** Time played so far. */
  ms: number;
  help: boolean;
  /** The one take-back after hitting a mine in help mode. */
  undoUsed: boolean;
  at: string;
}

export interface SudokuSave {
  level: SudokuLevel;
  /** Set on the daily Sudoku: its day. */
  day?: string;
  puzzle: number[];
  solution: number[];
  values: number[];
  /** Pencil notes, a bit mask per square. */
  notes: number[];
  ms: number;
  help: boolean;
  at: string;
}

export interface Save2048 {
  grid: number[];
  score: number;
  help: boolean;
  /** Already reached 2048 and chose to keep going. */
  goingOn?: boolean;
  at: string;
}

export interface ArcadeRecord {
  mines: {
    /** Best time in ms per level. */
    best: Partial<Record<MinesLevel, number>>;
    /** Boards cleared without help, per level. */
    cleared: Partial<Record<MinesLevel, number>>;
    played: number;
    current?: MinesSave;
  };
  sudoku: {
    best: Partial<Record<SudokuLevel, number>>;
    /** Puzzles solved without help, per level. */
    solved: Partial<Record<SudokuLevel, number>>;
    /** Daily Sudokus solved, by day: the time, and whether help was on. */
    daily: Record<string, { ms: number; help: boolean }>;
    current?: SudokuSave;
    currentDaily?: SudokuSave;
  };
  g2048: {
    best: number;
    bestTile: number;
    games: number;
    current?: Save2048;
  };
  /** Memory, word search, word guess and Hangman. */
  study?: StudyRecord;
  /** Five letters. */
  five?: FiveRecord;
  /** Blocky worlds. */
  blocky?: BlockyRecord;
  /** The daily course challenge: day -> course -> marks. */
  courseDaily?: CourseDaily;
  /** Weekly bosses beaten: week -> courses. */
  boss?: BossRecord;
}

export function emptyArcade(): ArcadeRecord {
  return { mines: { best: {}, cleared: {}, played: 0 }, sudoku: { best: {}, solved: {}, daily: {} }, g2048: { best: 0, bestTile: 0, games: 0 } };
}

/** A finished Minesweeper board. */
export function recordMines(r: ArcadeRecord, level: MinesLevel, won: boolean, ms: number, help: boolean): { next: ArcadeRecord; newBest: boolean } {
  const mines = { ...r.mines, best: { ...r.mines.best }, cleared: { ...r.mines.cleared }, played: r.mines.played + 1 };
  delete mines.current;
  let newBest = false;
  if (won && !help) {
    mines.cleared[level] = (mines.cleared[level] ?? 0) + 1;
    const old = mines.best[level];
    if (old === undefined || ms < old) {
      mines.best[level] = ms;
      newBest = true;
    }
  }
  return { next: { ...r, mines }, newBest };
}

/** A solved Sudoku. */
export function recordSudoku(r: ArcadeRecord, save: SudokuSave, ms: number): { next: ArcadeRecord; newBest: boolean } {
  const sudoku = { ...r.sudoku, best: { ...r.sudoku.best }, solved: { ...r.sudoku.solved }, daily: { ...r.sudoku.daily } };
  let newBest = false;
  if (save.day) {
    delete sudoku.currentDaily;
    const old = sudoku.daily[save.day];
    if (!old || (old.help && !save.help) || (old.help === save.help && ms < old.ms)) sudoku.daily[save.day] = { ms, help: save.help };
  } else {
    delete sudoku.current;
  }
  if (!save.help) {
    sudoku.solved[save.level] = (sudoku.solved[save.level] ?? 0) + 1;
    const old = sudoku.best[save.level];
    if (!save.day && (old === undefined || ms < old)) {
      sudoku.best[save.level] = ms;
      newBest = true;
    }
  }
  return { next: { ...r, sudoku }, newBest };
}

/** A 2048 game that ended (or a score worth keeping as it goes). */
export function record2048(r: ArcadeRecord, score: number, tile: number, help: boolean, finished: boolean): ArcadeRecord {
  const g = { ...r.g2048 };
  if (finished) {
    g.games += 1;
    delete g.current;
  }
  if (!help) {
    g.best = Math.max(g.best, score);
    g.bestTile = Math.max(g.bestTile, tile);
  }
  return { ...r, g2048: g };
}

/**
 * Help mode lets a lost Minesweeper game or a full 2048 board be taken back. The end was already
 * counted, so the take-back un-counts it and the game is counted again when it really ends.
 */
export function takeBackMines(r: ArcadeRecord): ArcadeRecord {
  return { ...r, mines: { ...r.mines, played: Math.max(0, r.mines.played - 1) } };
}

export function takeBack2048(r: ArcadeRecord): ArcadeRecord {
  return { ...r, g2048: { ...r.g2048, games: Math.max(0, r.g2048.games - 1) } };
}

const later = <T extends { at: string }>(a: T | undefined, b: T | undefined): T | undefined => (!a ? b : !b ? a : b.at > a.at ? b : a);

function minEach<K extends string>(a: Partial<Record<K, number>>, b: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b) as [K, number][]) out[k] = out[k] === undefined ? v : Math.min(out[k]!, v);
  return out;
}

function maxEach<K extends string>(a: Partial<Record<K, number>>, b: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b) as [K, number][]) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}

/** Two devices' records: best times the lowest, scores and counts the highest, the newer unfinished game. */
export function mergeArcade(a: ArcadeRecord | undefined, b: ArcadeRecord | undefined): ArcadeRecord | undefined {
  if (!a || !b) return a ?? b;
  const daily = { ...a.sudoku.daily };
  for (const [day, d] of Object.entries(b.sudoku.daily)) {
    const old = daily[day];
    if (!old || (old.help && !d.help) || (old.help === d.help && d.ms < old.ms)) daily[day] = d;
  }
  const out: ArcadeRecord = {
    mines: { best: minEach(a.mines.best, b.mines.best), cleared: maxEach(a.mines.cleared, b.mines.cleared), played: Math.max(a.mines.played, b.mines.played) },
    sudoku: { best: minEach(a.sudoku.best, b.sudoku.best), solved: maxEach(a.sudoku.solved, b.sudoku.solved), daily },
    g2048: { best: Math.max(a.g2048.best, b.g2048.best), bestTile: Math.max(a.g2048.bestTile, b.g2048.bestTile), games: Math.max(a.g2048.games, b.g2048.games) }
  };
  const mines = later(a.mines.current, b.mines.current);
  if (mines) out.mines.current = mines;
  const sudoku = later(a.sudoku.current, b.sudoku.current);
  if (sudoku) out.sudoku.current = sudoku;
  const sudokuDaily = later(a.sudoku.currentDaily, b.sudoku.currentDaily);
  if (sudokuDaily) out.sudoku.currentDaily = sudokuDaily;
  const g = later(a.g2048.current, b.g2048.current);
  if (g) out.g2048.current = g;
  const study = mergeStudy(a.study, b.study);
  if (study) out.study = study;
  const five = mergeFive(a.five, b.five);
  if (five) out.five = five;
  const blocky = mergeBlocky(a.blocky, b.blocky);
  if (blocky) out.blocky = blocky;
  const courseDaily = mergeDaily(a.courseDaily, b.courseDaily);
  if (courseDaily) out.courseDaily = courseDaily;
  const boss = mergeBoss(a.boss, b.boss);
  if (boss) out.boss = boss;
  return out;
}

// ---------- reading saved or imported data ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const nums = (v: unknown, length: number, max: number): number[] | undefined =>
  Array.isArray(v) && v.length === length && v.every((x) => Number.isInteger(x) && x >= 0 && x <= max) ? (v as number[]) : undefined;

function readLevels<K extends string>(raw: unknown, keys: readonly K[]): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  if (!isObj(raw)) return out;
  for (const k of keys) {
    const v = num(raw[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function readMinesSave(raw: unknown): MinesSave | undefined {
  if (!isObj(raw) || !MINES_LEVELS.includes(raw.level as MinesLevel) || !isObj(raw.board) || typeof raw.at !== 'string') return undefined;
  const b = raw.board;
  const rows = num(b.rows);
  const cols = num(b.cols);
  const count = num(b.count);
  if (!rows || !cols || !count || rows * cols > 1000) return undefined;
  const size = rows * cols;
  const bools = (v: unknown) => (Array.isArray(v) && v.length === size ? v.map(Boolean) : undefined);
  const open = bools(b.open);
  const flags = bools(b.flags);
  const mines = Array.isArray(b.mines) && b.mines.every((m) => Number.isInteger(m) && m >= 0 && m < size) ? (b.mines as number[]) : undefined;
  if (!open || !flags || !mines || (mines.length !== 0 && mines.length !== count)) return undefined;
  const board: MinesBoard = { rows, cols, count, mines, open, flags };
  if (Number.isInteger(b.exploded)) board.exploded = b.exploded as number;
  return { level: raw.level as MinesLevel, board, ms: num(raw.ms) ?? 0, help: raw.help === true, undoUsed: raw.undoUsed === true, at: raw.at };
}

function readSudokuSave(raw: unknown): SudokuSave | undefined {
  if (!isObj(raw) || !SUDOKU_LEVELS.includes(raw.level as SudokuLevel) || typeof raw.at !== 'string') return undefined;
  const puzzle = nums(raw.puzzle, 81, 9);
  const solution = nums(raw.solution, 81, 9);
  const values = nums(raw.values, 81, 9);
  const notes = nums(raw.notes, 81, 0x3fe);
  if (!puzzle || !solution || !values || !notes) return undefined;
  const out: SudokuSave = { level: raw.level as SudokuLevel, puzzle, solution, values, notes, ms: num(raw.ms) ?? 0, help: raw.help === true, at: raw.at };
  if (typeof raw.day === 'string') out.day = raw.day;
  return out;
}

function read2048Save(raw: unknown): Save2048 | undefined {
  if (!isObj(raw) || typeof raw.at !== 'string') return undefined;
  const grid = Array.isArray(raw.grid) && raw.grid.length === 16 && raw.grid.every((v) => v === 0 || (Number.isInteger(v) && v >= 2 && (v & (v - 1)) === 0)) ? (raw.grid as number[]) : undefined;
  if (!grid) return undefined;
  const out: Save2048 = { grid, score: num(raw.score) ?? 0, help: raw.help === true, at: raw.at };
  if (raw.goingOn === true) out.goingOn = true;
  return out;
}

export function readArcade(raw: unknown): ArcadeRecord | undefined {
  if (!isObj(raw)) return undefined;
  const out = emptyArcade();
  const m = isObj(raw.mines) ? raw.mines : {};
  out.mines.best = readLevels(m.best, MINES_LEVELS);
  out.mines.cleared = readLevels(m.cleared, MINES_LEVELS);
  out.mines.played = num(m.played) ?? 0;
  const mc = readMinesSave(m.current);
  if (mc) out.mines.current = mc;
  const s = isObj(raw.sudoku) ? raw.sudoku : {};
  out.sudoku.best = readLevels(s.best, SUDOKU_LEVELS);
  out.sudoku.solved = readLevels(s.solved, SUDOKU_LEVELS);
  if (isObj(s.daily)) {
    for (const [day, d] of Object.entries(s.daily)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(day) && isObj(d) && num(d.ms) !== undefined) out.sudoku.daily[day] = { ms: d.ms as number, help: d.help === true };
    }
  }
  const sc = readSudokuSave(s.current);
  if (sc && !sc.day) out.sudoku.current = sc;
  const sd = readSudokuSave(s.currentDaily);
  if (sd?.day) out.sudoku.currentDaily = sd;
  const g = isObj(raw.g2048) ? raw.g2048 : {};
  out.g2048.best = num(g.best) ?? 0;
  out.g2048.bestTile = num(g.bestTile) ?? 0;
  out.g2048.games = num(g.games) ?? 0;
  const gc = read2048Save(g.current);
  if (gc) out.g2048.current = gc;
  const study = readStudy(raw.study);
  if (study) out.study = study;
  const five = readFive(raw.five);
  if (five) out.five = five;
  const blocky = readBlocky(raw.blocky);
  if (blocky) out.blocky = blocky;
  const courseDaily = readDaily(raw.courseDaily);
  if (courseDaily) out.courseDaily = courseDaily;
  const boss = readBoss(raw.boss);
  if (boss) out.boss = boss;
  return out;
}

/** A time as m:ss (or h:mm:ss past an hour). */
export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
