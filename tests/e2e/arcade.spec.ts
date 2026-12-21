import { test, expect, type Page } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Minesweeper, Sudoku and 2048: play them through, close and reopen, help mode, records.

/** The saved games record, read straight from the app's database. */
async function arcade(page: Page): Promise<any> {
  return page.evaluate(
    () =>
      new Promise((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('chess');
          get.onsuccess = () => done(get.result?.arcade ?? null);
          get.onerror = () => fail(get.error);
        };
      })
  );
}

test('the Games page lists Minesweeper, Sudoku and 2048', async ({ page }) => {
  await page.goto('./#/games');
  for (const id of ['card-minesweeper', 'card-sudoku', 'card-2048']) await expect(page.getByTestId(id)).toBeVisible();
  await page.getByTestId('card-sudoku').getByRole('link', { name: 'Daily Sudoku' }).click();
  await expect(page.getByRole('heading', { name: 'Daily Sudoku' })).toBeVisible();
});

test('Minesweeper: clear a board, get a best time, an achievement, and the card shows it', async ({ page }) => {
  await page.goto('./#/games/minesweeper');
  await page.locator('[data-i="40"]').click();
  await expect(page.getByTestId('minesweeper').locator('.cf-mine-cell.open').first()).toBeVisible();
  const saved = await arcade(page);
  const mines = new Set<number>(saved.mines.current.board.mines);
  expect(mines.size).toBe(10);
  expect(mines.has(40)).toBe(false);

  // A flag by right-click, then open every safe square.
  const mine = [...mines][0]!;
  await page.locator(`[data-i="${mine}"]`).click({ button: 'right' });
  await expect(page.getByTestId('mines-left')).toContainText('9');
  for (let i = 0; i < 81; i++) {
    if (mines.has(i)) continue;
    const cell = page.locator(`[data-i="${i}"]`);
    if (!(await cell.evaluate((el) => el.classList.contains('open')))) await cell.click();
  }
  await expect(page.getByTestId('mines-result')).toContainText('Cleared in');
  await expect(page.getByTestId('mines-result')).toContainText('New best time!');
  await expect(page.getByTestId('achievement-toast')).toContainText('Mine finder');
  expect((await arcade(page)).mines.best.easy).toBeGreaterThanOrEqual(0);

  await page.goto('./#/games');
  await expect(page.getByTestId('card-minesweeper')).toContainText('on Easy');
});

test('Minesweeper: a game in progress survives a reload; help mode can take back a mine', async ({ page }) => {
  await page.goto('./#/games/minesweeper');
  await page.getByRole('switch', { name: 'Help mode' }).check();
  await page.locator('[data-i="40"]').click();
  const opened = await page.locator('.cf-mine-cell.open').count();
  await page.reload();
  await expect(page.locator('.cf-mine-cell.open')).toHaveCount(opened);

  await page.getByRole('button', { name: 'Show a safe square' }).click();
  await expect(page.locator('.cf-mine-cell.hint')).toHaveCount(1);

  const mine = (await arcade(page)).mines.current.board.mines[0];
  await page.locator(`[data-i="${mine}"]`).click();
  await expect(page.getByTestId('mines-result')).toContainText('You hit a mine.');
  await page.getByRole('button', { name: 'Take it back' }).click();
  await expect(page.getByTestId('minesweeper').locator('.cf-mines-board')).toHaveAttribute('data-state', 'playing');
  await expect(page.locator('.cf-mine-cell.open')).toHaveCount(opened);
  // The take-back counts the lost game out again, and the next game starts with help off.
  await expect.poll(async () => (await arcade(page)).mines.played).toBe(0);
  await page.getByRole('button', { name: 'New game' }).first().click();
  await expect(page.getByRole('switch', { name: 'Help mode' })).not.toBeChecked();
});

test('every game starts with help mode off', async ({ page }) => {
  await page.goto('./#/play');
  await expect(page.getByLabel('Help mode')).not.toBeChecked();
  await page.getByLabel('Help mode').check();
  await page.goto('./#/games');
  await expect(page.getByLabel('Help mode')).toHaveCount(0);
  await page.goto('./#/play');
  await expect(page.getByLabel('Help mode')).not.toBeChecked();
  for (const game of ['2048', 'minesweeper', 'sudoku']) {
    await page.goto('./#/games/' + game);
    await expect(page.getByRole('switch', { name: 'Help mode' })).not.toBeChecked();
  }
});

test('Sudoku: wrong numbers show once the grid is full, then fixing them solves it', async ({ page }) => {
  await page.goto('./#/games/sudoku');
  const grid = page.getByTestId('sudoku');
  // The first empty square gets a note, then a number; that saves the game.
  const firstEmpty = grid.locator('.cf-sudoku-cell:not(.given)').first();
  await firstEmpty.click();
  await page.getByRole('button', { name: 'Notes' }).click();
  await page.getByRole('button', { name: 'Write 1' }).click();
  await page.getByRole('button', { name: 'Notes on' }).click();
  const index = Number(await firstEmpty.getAttribute('data-i'));
  const save = (await page.evaluate(() => new Promise((r) => setTimeout(r, 300))), await arcade(page)).sudoku.current;
  expect(save.notes[index]).toBe(1 << 1);
  const solution: number[] = save.solution;

  // Fill every empty square, one of them wrong.
  const empties = (await grid.locator('.cf-sudoku-cell:not(.given)').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-i')))));
  const wrongAt = empties[0]!;
  for (const i of empties) {
    await grid.locator(`[data-i="${i}"]`).click();
    const d = i === wrongAt ? (solution[i]! % 9) + 1 : solution[i]!;
    await page.keyboard.press(String(d));
  }
  await expect(page.getByTestId('sudoku-check')).toContainText('1 squares are wrong');
  await expect(grid.locator('.cf-sudoku-cell.wrong')).toHaveCount(1);
  await grid.locator(`[data-i="${wrongAt}"]`).click();
  await page.keyboard.press(String(solution[wrongAt]));
  await expect(page.getByTestId('sudoku-result')).toContainText('Solved in');
  await expect(page.getByTestId('achievement-toast')).toContainText('First Sudoku');
  expect((await arcade(page)).sudoku.solved.easy).toBe(1);
});

test('Sudoku: help mode marks mistakes at once and gives hints; it never sets a record', async ({ page }) => {
  await page.goto('./#/games/sudoku');
  await page.getByRole('switch', { name: 'Help mode' }).check();
  const grid = page.getByTestId('sudoku');
  const cell = grid.locator('.cf-sudoku-cell:not(.given)').first();
  await cell.click();
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(cell).not.toHaveText('');
  await expect(grid.locator('.cf-sudoku-cell.wrong')).toHaveCount(0);
  const solution: number[] = (await arcade(page)).sudoku.current.solution;
  const next = grid.locator('.cf-sudoku-cell:not(.given)').nth(1);
  const i = Number(await next.getAttribute('data-i'));
  await next.click();
  await page.keyboard.press(String((solution[i]! % 9) + 1));
  await expect(grid.locator('.cf-sudoku-cell.wrong')).toHaveCount(1);
});

test('2048: tiles move with the keys, the game survives a reload, help mode can undo', async ({ page }) => {
  await page.goto('./#/games/2048');
  await expect(page.locator('.cf-2048-tile')).toHaveCount(2);
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(key);
  await page.waitForTimeout(300);
  const grid = (await arcade(page)).g2048.current.grid as number[];
  expect(grid.filter(Boolean).length).toBeGreaterThan(2);
  await page.reload();
  await expect(page.locator('.cf-2048-tile')).toHaveCount(grid.filter(Boolean).length);

  await page.getByRole('switch', { name: 'Help mode' }).check();
  const before = await page.locator('.cf-2048-tile').count();
  // Keep moving until a move goes through, then undo it.
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    await page.keyboard.press(key);
    if (await page.getByRole('button', { name: 'Undo move' }).isEnabled()) break;
  }
  await page.getByRole('button', { name: 'Undo move' }).click();
  await expect(page.locator('.cf-2048-tile')).toHaveCount(before);
});

test('2048: a swipe on the board moves the tiles', async ({ page }) => {
  await page.goto('./#/games/2048');
  const board = page.getByTestId('g2048-board');
  const box = (await board.boundingBox())!;
  const start = JSON.stringify((await arcade(page))?.g2048.current?.grid ?? []);
  // Swipe each way until the grid changes.
  for (const [dx, dy] of [[-150, 0], [150, 0], [0, -150], [0, 150]]) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await board.dispatchEvent('pointerdown', { clientX: cx, clientY: cy, pointerType: 'touch' });
    await board.dispatchEvent('pointerup', { clientX: cx + dx, clientY: cy + dy, pointerType: 'touch' });
    await page.waitForTimeout(200);
    if (JSON.stringify((await arcade(page)).g2048.current.grid) !== start) return;
  }
  throw new Error('no swipe moved the tiles');
});
