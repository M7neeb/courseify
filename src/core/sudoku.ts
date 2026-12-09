// Sudoku: making puzzles with exactly one solution, and checking them. A grid is 81 numbers, row by
// row, 0 for an empty square.

export type SudokuLevel = 'easy' | 'medium' | 'hard' | 'expert';
export const SUDOKU_LEVELS: readonly SudokuLevel[] = ['easy', 'medium', 'hard', 'expert'];

/** How many numbers each level starts with (fewer is harder), and whether it may need more than singles. */
const LEVEL: Record<SudokuLevel, { clues: number; singlesOnly: boolean }> = {
  easy: { clues: 40, singlesOnly: true },
  medium: { clues: 33, singlesOnly: true },
  hard: { clues: 28, singlesOnly: false },
  expert: { clues: 24, singlesOnly: false }
};

/** A small seeded random number generator, so the daily Sudoku is the same on every device. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const ROW = (i: number) => Math.floor(i / 9);
const COL = (i: number) => i % 9;
const BOX = (i: number) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);

/** The squares that share a row, column or box with each square. */
export const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, i) => {
  const out: number[] = [];
  for (let k = 0; k < 81; k++) if (k !== i && (ROW(k) === ROW(i) || COL(k) === COL(i) || BOX(k) === BOX(i))) out.push(k);
  return out;
});

const ALL = 0x3fe; // bits 1..9

function candidates(grid: readonly number[], i: number): number {
  let used = 0;
  for (const p of PEERS[i]!) used |= 1 << grid[p]!;
  return ALL & ~used;
}

const bitsOf = (mask: number): number[] => {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
};

/** Counts solutions, stopping at `limit`. Fills `grid` with the first solution found when `keep` is set. */
function solve(grid: number[], limit: number, random?: () => number, keep = false): number {
  let best = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (grid[i]) continue;
    const mask = candidates(grid, i);
    const n = bitsOf(mask).length;
    if (n === 0) return 0;
    if (n < bestCount) {
      best = i;
      bestMask = mask;
      bestCount = n;
      if (n === 1) break;
    }
  }
  if (best < 0) return 1;
  const digits = bitsOf(bestMask);
  if (random) {
    for (let i = digits.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [digits[i], digits[j]] = [digits[j]!, digits[i]!];
    }
  }
  let found = 0;
  for (const d of digits) {
    grid[best] = d;
    found += solve(grid, limit - found, random, keep);
    if (found >= limit) {
      if (keep) return found;
      break;
    }
  }
  grid[best] = 0;
  return found;
}

export function countSolutions(grid: readonly number[], limit = 2): number {
  return solve([...grid], limit);
}

export function solution(grid: readonly number[]): number[] | null {
  const g = [...grid];
  return solve(g, 1, undefined, true) ? g : null;
}

/** Whether the puzzle can be finished with naked and hidden singles alone (the gentle techniques). */
export function solvableBySingles(puzzle: readonly number[]): boolean {
  const g = [...puzzle];
  for (;;) {
    let progress = false;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const c = bitsOf(candidates(g, i));
      if (c.length === 0) return false;
      if (c.length === 1) {
        g[i] = c[0]!;
        progress = true;
      }
    }
    // Hidden singles: a digit with only one place left in a row, column or box.
    for (let unit = 0; unit < 27; unit++) {
      const cells: number[] = [];
      for (let i = 0; i < 81; i++) {
        const inUnit = unit < 9 ? ROW(i) === unit : unit < 18 ? COL(i) === unit - 9 : BOX(i) === unit - 18;
        if (inUnit) cells.push(i);
      }
      for (let d = 1; d <= 9; d++) {
        if (cells.some((i) => g[i] === d)) continue;
        const spots = cells.filter((i) => !g[i] && candidates(g, i) & (1 << d));
        if (spots.length === 1) {
          g[spots[0]!] = d;
          progress = true;
        }
      }
    }
    if (g.every(Boolean)) return true;
    if (!progress) return false;
  }
}

export interface SudokuPuzzle {
  puzzle: number[];
  solution: number[];
}

function attempt(level: SudokuLevel, random: () => number): SudokuPuzzle {
  const full = Array(81).fill(0) as number[];
  solve(full, 1, random, true);
  const puzzle = [...full];
  const order = Array.from({ length: 81 }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const { clues, singlesOnly } = LEVEL[level];
  let left = 81;
  for (const i of order) {
    if (left <= clues) break;
    const keep = puzzle[i]!;
    puzzle[i] = 0;
    if (countSolutions(puzzle) !== 1 || (singlesOnly && !solvableBySingles(puzzle))) puzzle[i] = keep;
    else left--;
  }
  return { puzzle, solution: full };
}

/**
 * A new puzzle with exactly one solution. Hard and Expert try a few times for one that needs more
 * than singles, so they really are harder than Medium.
 */
export function makeSudoku(level: SudokuLevel, random: () => number = Math.random): SudokuPuzzle {
  let best = attempt(level, random);
  if (LEVEL[level].singlesOnly) return best;
  for (let tries = 0; tries < 6 && solvableBySingles(best.puzzle); tries++) best = attempt(level, random);
  return best;
}

/** The daily Sudoku (Medium), the same everywhere on a given UTC day. */
export function dailySudoku(day: string): SudokuPuzzle {
  return makeSudoku('medium', seeded(seedOf('sudoku-' + day)));
}

/** Squares whose number clashes with another in its row, column or box. */
export function clashes(grid: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < 81; i++) {
    if (!grid[i]) continue;
    for (const p of PEERS[i]!) if (grid[p] === grid[i]) out.add(i);
  }
  return out;
}

/** Notes are a bit mask per square (bit d for digit d). Placing a number clears it from the peers' notes. */
export function clearNotes(notes: readonly number[], i: number, digit: number): number[] {
  const out = [...notes];
  out[i] = 0;
  for (const p of PEERS[i]!) out[p] = out[p]! & ~(1 << digit);
  return out;
}
