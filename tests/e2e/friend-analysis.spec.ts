import { test, expect, type Page } from '@playwright/test';

// Pass and play, the analysis board and achievements.

async function move(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click();
  await page.locator(`[data-square="${to}"]`).click();
}

/** Resign and draw sit in the side panel on wide screens and in the game menu on phones. */
async function gameButton(page: Page, name: RegExp) {
  const side = page.locator('.cf-game-side').getByRole('button', { name });
  if (await side.isVisible()) return side;
  const menu = page.getByRole('dialog', { name: 'Menu' });
  if (!(await menu.isVisible())) await page.locator('.cf-action-bar').getByRole('button', { name: 'Menu' }).click();
  return menu.getByRole('button', { name });
}

async function startFriendGame(page: Page) {
  await page.goto('./#/play/friend');
  await page.getByRole('textbox', { name: 'White' }).fill('Sam');
  await page.getByRole('textbox', { name: 'Black' }).fill('Alex');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page).toHaveURL(/#\/play\/friend\/\w+/);
}

test('two players finish a game on one device; it is saved, reviewable and earns an achievement', async ({ page }) => {
  test.setTimeout(150_000);
  await startFriendGame(page);
  await expect(page.locator('.cf-tabbar')).toHaveCount(0);
  for (const [a, b] of [['e2', 'e4'], ['e7', 'e5'], ['d1', 'h5'], ['b8', 'c6'], ['f1', 'c4'], ['g8', 'f6'], ['h5', 'f7']]) await move(page, a, b);
  await expect(page.locator('.cf-over-title')).toHaveText('Sam won');
  await expect(page.locator('.cf-over-reason')).toHaveText('Checkmate');
  await expect(page.getByTestId('achievement-toast')).toContainText('Over the board');

  // It is still there after a reload, in My games, and not counted in the bot stats.
  await page.reload();
  await expect(page.locator('.cf-over-title')).toHaveText('Sam won');
  await page.goto('./#/play/games');
  const row = page.locator('li[data-kind="friend"]');
  await expect(row).toContainText('Sam vs Alex');
  await expect(row).toContainText('Sam won');
  await expect(page.locator('.cf-game-stats')).toContainText('0 won');

  await row.getByRole('link', { name: /Analyse|Review/ }).click();
  const quick = page.getByRole('button', { name: 'Quick' });
  if (await quick.isVisible()) await quick.click();
  await expect(page.locator('.cf-sum-player').first()).toContainText('Sam', { timeout: 90_000 });
  await expect(page.locator('.cf-sum-player').nth(1)).toContainText('Alex');

  await page.goto('./#/play/achievements');
  await expect(page.getByTestId('achievement-count')).toHaveText('1 of 48 earned');
  await expect(page.locator('li[data-id="friend-game"]')).toHaveClass(/earned/);
});

test('a friend game can be resigned by the side to move and continued after leaving', async ({ page }) => {
  await startFriendGame(page);
  await move(page, 'e2', 'e4');
  await page.goto('./#/play/friend');
  await page.getByRole('link', { name: 'Continue Sam vs Alex' }).click();
  await expect(page.locator('.cf-move-strip')).toContainText('e4');
  // Black is to move, so Black resigns.
  await (await gameButton(page, /Alex resigns/)).click();
  await (await gameButton(page, /Sure\? Alex resigns/)).click();
  await expect(page.locator('.cf-over-title')).toHaveText('Sam won');
  await expect(page.locator('.cf-over-reason')).toHaveText('Alex resigned');
});

test('the analysis board shows engine lines and can hand its position to a bot game', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./#/play/analysis');
  await move(page, 'e2', 'e4');
  await move(page, 'e7', 'e5');
  await expect(page.getByTestId('analysis-moves')).toContainText('e5');
  await expect(page.locator('.cf-engine-line')).toHaveCount(3, { timeout: 60_000 });

  // Going back a move and playing a different one starts a new line.
  await page.getByRole('button', { name: 'Back one move' }).click();
  await move(page, 'c7', 'c5');
  await expect(page.getByTestId('analysis-moves')).toContainText('c5');
  await expect(page.getByTestId('analysis-moves')).not.toContainText('e5');

  await page.getByRole('button', { name: 'Play a bot from here' }).click();
  await expect(page.getByTestId('from-position')).toContainText('White to move');
  await expect(page.getByText('Games from a set-up position are not rated.')).toBeVisible();
  await page.getByRole('button', { name: 'Pip 250' }).click();
  await page.locator('.cf-bot-play').click();
  await expect(page.locator('.cf-pieces .cf-piece[data-on="c5"]')).toBeAttached();
  await expect(page.getByText('Rated', { exact: true })).toHaveCount(0);
});

test('arrow keys still step through moves after a board switch was tapped', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await page.goto('./#/play/analysis');
  await move(page, 'e2', 'e4');
  await move(page, 'e7', 'e5');
  await page.locator('.cf-board-settings > summary').click();
  await page.getByRole('checkbox', { name: 'Show coordinates' }).click();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.cf-pieces .cf-piece[data-on="e7"]')).toBeAttached();
});
