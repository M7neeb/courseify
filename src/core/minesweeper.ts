// Minesweeper rules. A board is a flat list of cells, row by row. Mines are laid on the first tap,
// away from it, so the first tap always opens an area.

export type MinesLevel = 'easy' | 'medium' | 'hard';
export const MINES_LEVELS: readonly MinesLevel[] = ['easy', 'medium', 'hard'];

/** Board sizes. Hard is 16 by 30; on a phone it stands upright (30 rows, 16 columns). */
export function minesSize(level: MinesLevel, upright = false): { rows: number; cols: number; mines: number } {
  if (level === 'easy') return { rows: 9, cols: 9, mines: 10 };
  if (level === 'medium') return { rows: 16, cols: 16, mines: 40 };
  return upright ? { rows: 30, cols: 16, mines: 99 } : { rows: 16, cols: 30, mines: 99 };
}

export interface MinesBoard {
  rows: number;
  cols: number;
  /** How many mines the board has (also before they are laid). */
  count: number;
  /** Indexes of the mines; empty until the first tap. */
  mines: number[];
  open: boolean[];
  flags: boolean[];
  /** The mine that went off, if one did. */
  exploded?: number;
}

export function emptyBoard(rows: number, cols: number, count: number): MinesBoard {
  return { rows, cols, count, mines: [], open: Array(rows * cols).fill(false), flags: Array(rows * cols).fill(false) };
}

export function neighbours(i: number, rows: number, cols: number): number[] {
  const r = Math.floor(i / cols);
  const c = i % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) out.push(rr * cols + cc);
    }
  }
  return out;
}

/** Lays the mines anywhere but the tapped square and the squares around it. */
export function layMines(board: MinesBoard, safe: number, random: () => number = Math.random): MinesBoard {
  const keepClear = new Set([safe, ...neighbours(safe, board.rows, board.cols)]);
  // On a tiny board there may not be room to keep all neighbours clear; then only the tapped square is.
  const total = board.rows * board.cols;
  if (total - keepClear.size < board.count) {
    keepClear.clear();
    keepClear.add(safe);
  }
  const spots: number[] = [];
  for (let i = 0; i < total; i++) if (!keepClear.has(i)) spots.push(i);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [spots[i], spots[j]] = [spots[j]!, spots[i]!];
  }
  return { ...board, mines: spots.slice(0, board.count).sort((a, b) => a - b) };
}

/** The number on every square: how many mines touch it (-1 for a mine). */
export function numbers(board: MinesBoard): number[] {
  const out = Array(board.rows * board.cols).fill(0) as number[];
  for (const m of board.mines) {
    out[m] = -1;
    for (const n of neighbours(m, board.rows, board.cols)) if (out[n] !== -1) out[n] = out[n]! + 1;
  }
  return out;
}

/** Opens a square (and, for a blank one, everything around it). Flagged squares stay shut. */
export function reveal(board: MinesBoard, i: number, random?: () => number): MinesBoard {
  if (board.open[i] || board.flags[i] || isOver(board)) return board;
  let b = board.mines.length === 0 ? layMines(board, i, random) : board;
  const mines = new Set(b.mines);
  if (mines.has(i)) return { ...b, open: b.open.map((o, k) => o || k === i), exploded: i };
  const nums = numbers(b);
  const open = [...b.open];
  const stack = [i];
  while (stack.length) {
    const k = stack.pop()!;
    if (open[k] || b.flags[k]) continue;
    open[k] = true;
    if (nums[k] === 0) for (const n of neighbours(k, b.rows, b.cols)) if (!open[n]) stack.push(n);
  }
  b = { ...b, open };
  return b;
}

/** Tapping an open number whose flags are all placed opens the rest of its neighbours. */
export function chord(board: MinesBoard, i: number): MinesBoard {
  if (!board.open[i] || isOver(board)) return board;
  const nums = numbers(board);
  const around = neighbours(i, board.rows, board.cols);
  const flagged = around.filter((n) => board.flags[n]).length;
  if (nums[i]! <= 0 || flagged !== nums[i]) return board;
  let b = board;
  for (const n of around) if (!b.open[n] && !b.flags[n]) b = reveal(b, n);
  return b;
}

export function toggleFlag(board: MinesBoard, i: number): MinesBoard {
  if (board.open[i] || isOver(board)) return board;
  const flags = [...board.flags];
  flags[i] = !flags[i];
  return { ...board, flags };
}

export function isLost(board: MinesBoard): boolean {
  return board.exploded !== undefined;
}

export function isWon(board: MinesBoard): boolean {
  if (board.mines.length === 0 || isLost(board)) return false;
  return board.open.filter(Boolean).length === board.rows * board.cols - board.count;
}

export function isOver(board: MinesBoard): boolean {
  return isLost(board) || isWon(board);
}

export function minesLeft(board: MinesBoard): number {
  return board.count - board.flags.filter(Boolean).length;
}

/**
 * A shut square without a mine, for help mode. Prefers one next to an open square, where it helps
 * most. Before the first tap any square is safe, so it picks the middle.
 */
export function safeSquare(board: MinesBoard, random: () => number = Math.random): number | null {
  if (isOver(board)) return null;
  if (board.mines.length === 0) return Math.floor(board.rows / 2) * board.cols + Math.floor(board.cols / 2);
  const mines = new Set(board.mines);
  const shut: number[] = [];
  const edge: number[] = [];
  for (let i = 0; i < board.open.length; i++) {
    if (board.open[i] || mines.has(i)) continue;
    shut.push(i);
    if (neighbours(i, board.rows, board.cols).some((n) => board.open[n])) edge.push(i);
  }
  const pool = edge.length ? edge : shut;
  return pool.length ? pool[Math.floor(random() * pool.length)]! : null;
}
