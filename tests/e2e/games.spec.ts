import { test, expect, type Page } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// The Games area: its own page in the menu, a dark look on every chess screen whatever the app
// theme is, and a game screen that fits a phone without scrolling.

const GAMES_BG = 'rgb(48, 46, 43)';

async function useLightTheme(page: Page) {
  await page.goto('./#/settings');
  // The light/dark/system picker is the only select with a 'light' option.
  await page.locator('select:has(option[value="light"])').selectOption('light');
}

const pageBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('the menu opens the Games page, which leads to chess', async ({ page, isMobile }) => {
  await page.goto('./#/home');
  if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Games', exact: true }).first().click();
  await expect(page).toHaveURL(/#\/games$/);
  await expect(page.getByRole('heading', { name: 'Games', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Play a bot' }).click();
  await expect(page).toHaveURL(/#\/play$/);
  await page.locator('.cf-games-back').click();
  await expect(page).toHaveURL(/#\/games$/);
});

test('the menu entry reads Spiele in German', async ({ page, isMobile }) => {
  await page.goto('./#/settings');
  await page.getByLabel('App language').selectOption('de');
  await page.goto('./#/games');
  await expect(page.getByRole('heading', { name: 'Spiele', level: 1 })).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: 'Navigation öffnen' }).click();
  await expect(page.getByRole('link', { name: 'Spiele', exact: true }).first()).toBeVisible();
});

test('every Games screen is dark in the light theme, and leaving Games brings the light look back', async ({ page }) => {
  await useLightTheme(page);
  const lightBg = await pageBg(page);
  expect(lightBg).not.toBe(GAMES_BG);
  for (const route of ['#/games', '#/play', '#/play/games', '#/play/endgames', '#/play/board', '#/play/endgame/kq-k']) {
    await page.goto('./' + route);
    await expect(page.locator('main')).toBeVisible();
    await expect.poll(() => pageBg(page), { message: route }).toBe(GAMES_BG);
  }
  await page.goto('./#/home');
  await expect.poll(() => pageBg(page)).toBe(lightBg);
  expect(await page.evaluate(() => document.documentElement.dataset.area)).toBeUndefined();
});

test('old chess links still open their screens', async ({ page }) => {
  await page.goto('./#/play/review/no-such-game');
  await expect(page.locator('main')).toBeVisible();
  await page.goto('./#/play/endgames');
  await expect(page.getByRole('link', { name: 'Play bots' })).toBeVisible();
});

test('on a phone the whole game fits on one screen, with its own bottom bar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Pip 250' }).click();
  await page.locator('.cf-bot-play').click();
  await expect(page.locator('.cf-board')).toBeVisible();
  await expect(page.locator('.cf-tabbar')).toHaveCount(0);

  const bar = (await page.locator('.cf-action-bar').boundingBox())!;
  const board = (await page.locator('.cf-board').boundingBox())!;
  const bars = page.locator('.cf-player-bar');
  const lowerBar = (await bars.nth(1).boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(844);
  expect(board.y).toBeGreaterThanOrEqual(0);
  expect(lowerBar.y + lowerBar.height).toBeLessThanOrEqual(bar.y);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  // The menu holds the game's other actions.
  await page.locator('.cf-action-bar').getByRole('button', { name: 'Menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu.getByRole('button', { name: 'Flip board' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Abort' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
});

test('moves are listed with piece pictures', async ({ page }) => {
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Pip 250' }).click();
  await page.locator('.cf-bot-play').click();
  await page.locator('[data-square="g1"]').click();
  await page.locator('[data-square="f3"]').click();
  const first = page.locator('.cf-score-sheet li').first();
  await expect(first).toHaveText(/1\.\s*Nf3/);
  await expect(first.locator('.cf-san-piece[data-piece="wn"]')).toHaveCount(1);
});

test('a part that is gone after an update brings the new version instead of an empty page', async ({ page }) => {
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  // Gone for the page that is open, there for the page after it. Told by the page itself: a "load" event
  // reaches the test only after the new page has already asked for the file.
  const open = await page.evaluate(() => performance.timeOrigin);
  let asked = 0;
  await page.route(/assets\/Arcade-.*\.js/, async (route) => {
    const now = await page.evaluate(() => performance.timeOrigin);
    if (now !== open) return route.continue();
    asked += 1;
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('./#/games/2048');
  await expect(page.getByRole('heading', { name: '2048' })).toBeVisible();
  expect(asked).toBeGreaterThan(0);
});
