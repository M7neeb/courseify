// 2048 rules on a 4 by 4 grid. Tiles keep an id so the screen can slide them; a merge keeps the
// tile that was further along and the other one slides into it and disappears.

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Tile {
  id: number;
  value: number;
  row: number;
  col: number;
  /** Set on a tile made by a merge in the last move, so it can pop. */
  merged?: boolean;
  /** Set on a tile that appeared after the last move. */
  fresh?: boolean;
}

export const SIZE = 4;

export interface MoveResult {
  tiles: Tile[];
  /** Tiles swallowed by a merge, with the square they slid to. Shown for the slide, then dropped. */
  gone: Tile[];
  gained: number;
  moved: boolean;
}

export function move(tiles: readonly Tile[], dir: Direction): MoveResult {
  const out: Tile[] = [];
  const gone: Tile[] = [];
  let gained = 0;
  let moved = false;
  for (let line = 0; line < SIZE; line++) {
    // The tiles of one row or column, starting from the side they move towards.
    const inLine = tiles
      .filter((t) => (dir === 'left' || dir === 'right' ? t.row === line : t.col === line))
      .sort((a, b) => {
        const pa = dir === 'left' || dir === 'right' ? a.col : a.row;
        const pb = dir === 'left' || dir === 'right' ? b.col : b.row;
        return dir === 'left' || dir === 'up' ? pa - pb : pb - pa;
      });
    let slot = 0;
    let last: Tile | null = null;
    for (const t of inLine) {
      if (last && last.value === t.value && !last.merged) {
        last.value *= 2;
        last.merged = true;
        gained += last.value;
        gone.push({ ...t, row: last.row, col: last.col, merged: false, fresh: false });
        moved = true;
        continue;
      }
      const pos = dir === 'left' || dir === 'up' ? slot : SIZE - 1 - slot;
      const next: Tile = { id: t.id, value: t.value, row: dir === 'left' || dir === 'right' ? line : pos, col: dir === 'left' || dir === 'right' ? pos : line };
      if (next.row !== t.row || next.col !== t.col) moved = true;
      out.push(next);
      last = next;
      slot++;
    }
  }
  return { tiles: out, gone, gained, moved };
}

/** Puts a 2 (or now and then a 4) on a random empty square. */
export function spawn(tiles: readonly Tile[], id: number, random: () => number = Math.random): Tile[] {
  const taken = new Set(tiles.map((t) => t.row * SIZE + t.col));
  const empty: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) if (!taken.has(i)) empty.push(i);
  if (empty.length === 0) return [...tiles];
  const at = empty[Math.floor(random() * empty.length)]!;
  const value = random() < 0.9 ? 2 : 4;
  return [...tiles, { id, value, row: Math.floor(at / SIZE), col: at % SIZE, fresh: true }];
}

export function canMove(tiles: readonly Tile[]): boolean {
  if (tiles.length < SIZE * SIZE) return true;
  const at = new Map(tiles.map((t) => [t.row * SIZE + t.col, t.value]));
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = at.get(r * SIZE + c);
      if (c + 1 < SIZE && at.get(r * SIZE + c + 1) === v) return true;
      if (r + 1 < SIZE && at.get((r + 1) * SIZE + c) === v) return true;
    }
  }
  return false;
}

export function highest(tiles: readonly Tile[]): number {
  return Math.max(0, ...tiles.map((t) => t.value));
}

/** The grid as 16 numbers, row by row (0 = empty), for saving. */
export function toGrid(tiles: readonly Tile[]): number[] {
  const grid = Array(SIZE * SIZE).fill(0) as number[];
  for (const t of tiles) grid[t.row * SIZE + t.col] = t.value;
  return grid;
}

export function fromGrid(grid: readonly number[], firstId = 1): Tile[] {
  const out: Tile[] = [];
  grid.forEach((value, i) => {
    if (value > 0) out.push({ id: firstId + i, value, row: Math.floor(i / SIZE), col: i % SIZE });
  });
  return out;
}

/** A new game: two tiles. */
export function newTiles(random: () => number = Math.random): Tile[] {
  return spawn(spawn([], 1, random), 2, random).map((t) => ({ ...t, fresh: false }));
}
