import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chord, emptyBoard, isLost, isWon, layMines, minesLeft, minesSize, neighbours, numbers, reveal, safeSquare, toggleFlag } from './minesweeper.ts';
import { canMove, fromGrid, move, spawn, toGrid } from './game2048.ts';
import { emptyArcade, mergeArcade, readArcade, record2048, recordMines, takeBack2048, takeBackMines, recordSudoku, type SudokuSave } from './arcade.ts';
import { earnedAchievements } from './achievements.ts';
import { clashes, clearNotes, countSolutions, dailySudoku, makeSudoku, seeded, solvableBySingles } from './sudoku.ts';

// ---------- Minesweeper ----------

test('the first tap never hits a mine and opens an area', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { rows, cols, mines } = minesSize('easy');
    const b = reveal(emptyBoard(rows, cols, mines), 40, seeded(seed));
    assert.equal(b.mines.length, 10);
    assert.ok(!isLost(b));
    assert.ok(!b.mines.includes(40));
    for (const n of neighbours(40, rows, cols)) assert.ok(!b.mines.includes(n));
    assert.ok(b.open.filter(Boolean).length > 1);
  }
});

test('hard stands upright on a phone', () => {
  assert.deepEqual(minesSize('hard', true), { rows: 30, cols: 16, mines: 99 });
  assert.deepEqual(minesSize('hard', false), { rows: 16, cols: 30, mines: 99 });
});

test('numbers count the touching mines; opening every safe square wins', () => {
  let b = { ...emptyBoard(3, 3, 1), mines: [0] };
  assert.deepEqual(numbers(b), [-1, 1, 0, 1, 1, 0, 0, 0, 0]);
  b = reveal(b, 8);
  assert.ok(isWon(b));
  assert.equal(b.open[0], false);
});

test('opening a mine loses; flags guard squares and count down the mines left', () => {
  let b = { ...emptyBoard(3, 3, 1), mines: [0] };
  b = toggleFlag(b, 0);
  assert.equal(minesLeft(b), 0);
  assert.equal(reveal(b, 0), b);
  b = toggleFlag(b, 0);
  b = reveal(b, 0);
  assert.ok(isLost(b));
  assert.equal(b.exploded, 0);
});

test('a number with all its flags placed opens its other neighbours', () => {
  let b = { ...emptyBoard(3, 3, 2), mines: [0, 2] };
  b = reveal(b, 1);
  assert.equal(b.open.filter(Boolean).length, 1);
  assert.equal(chord(b, 1), b, 'nothing happens until the flags match the number');
  b = toggleFlag(toggleFlag(b, 0), 2);
  b = chord(b, 1);
  assert.deepEqual([3, 4, 5].map((i) => b.open[i]), [true, true, true]);
  assert.ok(!isLost(b));
});

test('a wrong flag makes the open-around tap set off a mine', () => {
  let b = { ...emptyBoard(3, 3, 1), mines: [0] };
  b = reveal(b, 1);
  b = toggleFlag(b, 3);
  b = chord(b, 1);
  assert.ok(isLost(b));
});

test('the safe square in help mode is never a mine', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = seeded(seed);
    let b = layMines(emptyBoard(16, 16, 40), 0, r);
    b = reveal(b, 0, r);
    const s = safeSquare(b, r)!;
    assert.ok(!b.mines.includes(s));
    assert.ok(!b.open[s]);
  }
});

// ---------- 2048 ----------

test('tiles slide and equal tiles merge once per move', () => {
  const tiles = fromGrid([2, 2, 2, 2, 4, 0, 4, 0, 0, 0, 0, 0, 8, 8, 16, 0]);
  const r = move(tiles, 'left');
  assert.deepEqual(toGrid(r.tiles), [4, 4, 0, 0, 8, 0, 0, 0, 0, 0, 0, 0, 16, 16, 0, 0]);
  assert.equal(r.gained, 4 + 4 + 8 + 16);
  assert.ok(r.moved);
  assert.equal(r.gone.length, 4);
});

test('moving right merges from the right side first', () => {
  const r = move(fromGrid([2, 2, 2, 0, ...Array(12).fill(0)]), 'right');
  assert.deepEqual(toGrid(r.tiles).slice(0, 4), [0, 0, 2, 4]);
});

test('up and down work on columns', () => {
  const grid = [2, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0];
  assert.deepEqual(toGrid(move(fromGrid(grid), 'up').tiles).filter((_, i) => i % 4 === 0), [4, 4, 0, 0]);
  assert.deepEqual(toGrid(move(fromGrid(grid), 'down').tiles).filter((_, i) => i % 4 === 0), [0, 0, 4, 4]);
});

test('a move that changes nothing does not count', () => {
  const r = move(fromGrid([2, 4, 0, 0, ...Array(12).fill(0)]), 'left');
  assert.equal(r.moved, false);
});

test('a full grid with no equal neighbours is the end', () => {
  const stuck = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  assert.equal(canMove(fromGrid(stuck)), false);
  const one = [...stuck];
  one[1] = 2;
  assert.equal(canMove(fromGrid(one)), true);
});

test('a new tile lands on an empty square', () => {
  const tiles = fromGrid([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 0]);
  const next = spawn(tiles, 99, seeded(3));
  assert.equal(next.length, 16);
  const t = next.find((x) => x.id === 99)!;
  assert.deepEqual([t.row, t.col], [3, 3]);
});

// ---------- Sudoku ----------

test('every level makes a puzzle with exactly one solution that matches', () => {
  for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
    const { puzzle, solution } = makeSudoku(level, seeded(7));
    assert.equal(countSolutions(puzzle), 1, level);
    assert.equal(clashes(solution).size, 0);
    puzzle.forEach((v, i) => v && assert.equal(v, solution[i]));
  }
});

test('easier levels give more numbers, and easy needs no advanced tricks', () => {
  const clues = (level: 'easy' | 'expert') => makeSudoku(level, seeded(11)).puzzle.filter(Boolean).length;
  assert.ok(clues('easy') >= 40);
  assert.ok(clues('expert') < 30);
  assert.ok(solvableBySingles(makeSudoku('easy', seeded(12)).puzzle));
});

test('the daily Sudoku is the same all day and changes the next day', () => {
  assert.deepEqual(dailySudoku('2026-12-10').puzzle, dailySudoku('2026-12-10').puzzle);
  assert.notDeepEqual(dailySudoku('2026-12-10').puzzle, dailySudoku('2026-12-11').puzzle);
});

test('clashes and notes', () => {
  const g = Array(81).fill(0);
  g[0] = 5;
  g[8] = 5;
  assert.deepEqual([...clashes(g)].sort((a, b) => a - b), [0, 8]);
  const notes = Array(81).fill(0b1111111110);
  const after = clearNotes(notes, 0, 5);
  assert.equal(after[0], 0);
  assert.equal(after[1]! & (1 << 5), 0);
  assert.equal(after[80], notes[80]);
});

// ---------- saving ----------

test('a board cleared with help never sets a best time or counts for achievements', () => {
  let r = recordMines(emptyArcade(), 'hard', true, 90_000, true).next;
  assert.equal(r.mines.best.hard, undefined);
  assert.equal(r.mines.played, 1);
  assert.ok(!earnedAchievements([], { endgames: {}, arcade: r }).has('mines-hard'));
  const res = recordMines(r, 'hard', true, 120_000, false);
  r = res.next;
  assert.ok(res.newBest);
  assert.equal(r.mines.best.hard, 120_000);
  assert.ok(earnedAchievements([], { endgames: {}, arcade: r }).has('mines-hard'));
  assert.equal(recordMines(r, 'hard', true, 130_000, false).newBest, false);
  assert.equal(recordMines(r, 'hard', false, 10_000, false).next.mines.best.hard, 120_000, 'a lost board is no record');
});

const sudokuSave = (over: Partial<SudokuSave> = {}): SudokuSave => ({
  level: 'expert', puzzle: Array(81).fill(0), solution: Array(81).fill(1), values: Array(81).fill(1), notes: Array(81).fill(0), ms: 0, help: false, at: '2026-12-10T10:00:00Z', ...over
});

test('a solved Sudoku keeps the best time; the daily one is kept by day', () => {
  let r = recordSudoku(emptyArcade(), sudokuSave(), 600_000).next;
  assert.equal(r.sudoku.best.expert, 600_000);
  const earned = earnedAchievements([], { endgames: {}, arcade: r });
  assert.ok(earned.has('sudoku-first') && earned.has('sudoku-hard') && earned.has('sudoku-expert'));
  r = recordSudoku(r, sudokuSave({ level: 'medium', day: '2026-12-10', help: true }), 200_000).next;
  r = recordSudoku(r, sudokuSave({ level: 'medium', day: '2026-12-10' }), 300_000).next;
  assert.deepEqual(r.sudoku.daily['2026-12-10'], { ms: 300_000, help: false }, 'a help-free solve beats a faster one with help');
  assert.equal(r.sudoku.best.medium, undefined, 'the daily is not a level best');
});

test('2048 keeps the best score and tile, without help only', () => {
  let r = record2048(emptyArcade(), 20_000, 2048, true, true);
  assert.equal(r.g2048.best, 0);
  r = record2048(r, 5_000, 512, false, true);
  assert.deepEqual([r.g2048.best, r.g2048.bestTile, r.g2048.games], [5_000, 512, 2]);
  const earned = earnedAchievements([], { endgames: {}, arcade: r });
  assert.ok(earned.has('tile-512') && !earned.has('tile-2048'));
});

test('two devices merge: lowest times, highest scores, newer unfinished game', () => {
  const a = recordMines(emptyArcade(), 'easy', true, 30_000, false).next;
  a.g2048.current = { grid: Array(16).fill(0), score: 10, help: false, at: '2026-12-10T08:00:00Z' };
  const b = record2048(recordMines(emptyArcade(), 'easy', true, 25_000, false).next, 900, 128, false, false);
  b.g2048.current = { grid: Array(16).fill(0), score: 900, help: false, at: '2026-12-10T09:00:00Z' };
  const m = mergeArcade(a, b)!;
  assert.equal(m.mines.best.easy, 25_000);
  assert.equal(m.g2048.best, 900);
  assert.equal(m.g2048.current?.score, 900);
});

test('saved data survives a round trip and junk is dropped', () => {
  const r = recordSudoku(emptyArcade(), sudokuSave(), 1000).next;
  r.sudoku.current = sudokuSave({ level: 'easy' });
  assert.deepEqual(readArcade(JSON.parse(JSON.stringify(r))), r);
  const junk = readArcade({ mines: { best: { easy: 'fast', hard: -4 }, current: { level: 'easy', board: { rows: 9 } } }, g2048: { current: { grid: [3], at: 'x' } } })!;
  assert.deepEqual(junk.mines.best, {});
  assert.equal(junk.mines.current, undefined);
  assert.equal(junk.g2048.current, undefined);
});

test('a game taken back after it ended is counted once, not twice', () => {
  // Minesweeper in help mode: hit a mine (counted), take it back, then clear the board.
  let r = recordMines(emptyArcade(), 'easy', false, 5000, true).next;
  r = takeBackMines(r);
  r = recordMines(r, 'easy', true, 9000, true).next;
  assert.equal(r.mines.played, 1);
  // 2048 in help mode: the board fills (counted), Undo, then it fills again.
  let g = record2048(emptyArcade(), 120, 16, true, true);
  g = takeBack2048(g);
  g = record2048(g, 160, 16, true, true);
  assert.equal(g.g2048.games, 1);
  assert.equal(takeBack2048(emptyArcade()).g2048.games, 0);
});
