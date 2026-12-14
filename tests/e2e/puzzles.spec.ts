import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../../src/assets/puzzles/puzzles.json', import.meta.url)), 'utf8')) as {
  puzzles: [string, string, string, number, number[]][];
};
const byId = new Map(raw.puzzles.map(([id, fen, moves]) => [id, { fen, moves: moves.split(' ') }]));

const board = (page: Page) => page.getByTestId('puzzle-board');

async function currentPuzzle(page: Page) {
  await expect(board(page)).toHaveAttribute('data-status', 'turn', { timeout: 15_000 });
  const id = (await board(page).getAttribute('data-puzzle')) ?? '';
  const p = byId.get(id);
  if (!p) throw new Error(`unknown puzzle ${id}`);
  return p;
}

async function move(page: Page, uci: string) {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

/** Plays the player's half of the solution, waiting for each reply. */
async function solve(page: Page) {
  const p = await currentPuzzle(page);
  for (let i = 1; i < p.moves.length; i += 2) {
    await expect(board(page)).toHaveAttribute('data-status', 'turn', { timeout: 10_000 });
    await move(page, p.moves[i]!);
  }
  await expect(board(page)).toHaveAttribute('data-status', 'solved');
}

/** A legal move in the puzzle position that is not the answer. */
async function wrongMove(page: Page) {
  const p = await currentPuzzle(page);
  const game = new Chess(p.fen);
  const setup = p.moves[0]!;
  game.move({ from: setup.slice(0, 2), to: setup.slice(2, 4), promotion: setup[4] });
  const bad = game.moves({ verbose: true }).find((m) => {
    if (m.from + m.to === p.moves[1]!.slice(0, 4) || m.promotion) return false;
    game.move(m);
    const mate = game.isCheckmate();
    game.undo();
    return !mate;
  });
  if (!bad) throw new Error('no wrong move found');
  await move(page, bad.from + bad.to);
}

test.beforeEach(async ({ page }) => {
  // Promotions go straight to a queen, so a solution is two clicks per move.
  await page.addInitScript(() => localStorage.setItem('courseify:chessPrefs', JSON.stringify({ autoQueen: true, animate: false })));
});

test('a solved rated puzzle raises the puzzle rating, and it is still there after a reload', async ({ page }) => {
  await page.goto('./#/play/puzzles');
  // Underpromotion puzzles need the piece picker; skip to another one.
  for (let tries = 0; tries < 10; tries += 1) {
    const p = await currentPuzzle(page);
    if (!p.moves.some((m, i) => i % 2 === 1 && m.length === 5 && !m.endsWith('q'))) break;
    await page.getByRole('button', { name: 'Next puzzle' }).click();
  }
  await solve(page);
  await expect(page.getByText('Solved', { exact: true })).toBeVisible();
  await expect(page.getByTestId('puzzle-change')).toHaveText(/^\+\d+$/);
  const rating = Number(await page.getByTestId('puzzle-rating').textContent());
  expect(rating).toBeGreaterThan(800);
  await expect(page.getByText('1 solved')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('puzzle-rating')).toHaveText(String(rating));
});

test('a wrong move fails the puzzle and lowers the rating; the theme filter picks matching puzzles', async ({ page }) => {
  await page.goto('./#/play/puzzles');
  await wrongMove(page);
  await expect(page.getByText('Not solved', { exact: true })).toBeVisible();
  await expect(page.getByTestId('puzzle-change')).toHaveText(/^−\d+$/);
  expect(Number(await page.getByTestId('puzzle-rating').textContent())).toBeLessThan(800);

  await page.getByRole('button', { name: 'Mate in 1' }).click();
  await expect(page.getByRole('button', { name: 'Mate in 1' })).toHaveAttribute('aria-pressed', 'true');
  const p = await currentPuzzle(page);
  expect(p.moves.length).toBe(2);
});

test('Puzzle Rush ends after three mistakes and keeps the best score', async ({ page }) => {
  await page.goto('./#/play/rush');
  await page.getByRole('button', { name: /3 minutes/ }).click();
  await solve(page);
  await expect(page.getByTestId('rush-score')).toHaveText('1');
  for (let i = 0; i < 3; i += 1) {
    await wrongMove(page);
    if (i < 2) await expect(board(page)).toHaveAttribute('data-status', 'setup');
  }
  await expect(page.getByTestId('rush-final')).toHaveText('1');
  await expect(page.getByText('Three mistakes')).toBeVisible();
  await expect(page.getByText('New best!')).toBeVisible();
  await page.getByRole('button', { name: 'Other mode' }).click();
  await expect(page.getByRole('button', { name: /3 minutes/ })).toContainText('Best: 1');
  await page.reload();
  await expect(page.getByRole('button', { name: /3 minutes/ })).toContainText('Best: 1');
});

test('the daily puzzle counts once a day and shows its streak on the Games page', async ({ page }) => {
  await page.goto('./#/games');
  await expect(page.getByTestId('daily-card')).toContainText('One puzzle a day');
  await page.getByTestId('daily-card').click();
  await expect(page).toHaveURL(/#\/play\/daily$/);
  await solve(page);
  await expect(page.getByTestId('daily-result')).toHaveText('Solved today');
  await expect(page.getByTestId('daily-streak')).toHaveText('Days in a row: 1');

  // Playing again and failing does not change today's result.
  await page.getByRole('button', { name: 'Play again' }).click();
  await wrongMove(page);
  await expect(page.getByTestId('daily-result')).toHaveText('Solved today');

  await page.goto('./#/games');
  await expect(page.getByTestId('daily-card')).toContainText('Solved today');
  await expect(page.getByTestId('daily-card')).toContainText('Days in a row: 1');
});
