import { test, expect } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// The app's bars: Games has its own tab in the bottom bar on phones and a link in the top bar on
// computers, stays lit on every Games screen, and the phone menu slides away when closed.

test('the bottom bar has a Games tab that stays lit on every Games screen', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('./#/home');
  const tabs = page.getByRole('navigation', { name: 'Main screens' });
  await expect(tabs.locator('.cf-tab-label')).toHaveText(['Today', 'Calendar', 'Homework', 'Courses', 'Games', 'Practice']);
  await expect(tabs.getByRole('link', { name: 'Today', exact: true })).toHaveAttribute('aria-current', 'page');

  await tabs.getByRole('link', { name: /^Games/ }).click();
  await expect(page).toHaveURL(/#\/games$/);
  await expect(page.getByRole('heading', { name: 'Games', level: 1 })).toBeVisible();
  const games = tabs.getByRole('link', { name: /^Games/ });
  await expect(games).toHaveAttribute('aria-current', 'page');
  await expect(tabs.getByRole('link', { name: 'Today', exact: true })).not.toHaveAttribute('aria-current', 'page');

  for (const hash of ['#/play/puzzles', '#/games/leaderboard', '#/games/sudoku']) {
    await page.goto('./' + hash);
    await expect(games, hash).toHaveAttribute('aria-current', 'page');
  }

  // Settings moved to the account menu; a page with no tab of its own lights none.
  await page.goto('./#/settings');
  await expect(tabs.locator('[aria-current="page"]')).toHaveCount(0);
  await expect(tabs.locator('.cf-tab-pill')).not.toHaveClass(/shown/);
  await page.locator('.cf-user summary').click();
  await expect(page.locator('.cf-user-menu').getByRole('link', { name: 'Settings' })).toBeVisible();
});

test('the Games tab marks an open daily puzzle', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('./#/home');
  const games = page.getByRole('navigation', { name: 'Main screens' }).getByRole('link', { name: /^Games/ });
  await expect(games.getByTestId('games-dot')).toBeVisible();
  await expect(games).toHaveAccessibleName(/Today's puzzle is waiting/);
});

test('the pill moves to the tab that was tapped', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('./#/home');
  const tabs = page.getByRole('navigation', { name: 'Main screens' });
  const pill = tabs.locator('.cf-tab-pill');
  const pillX = () => pill.evaluate((el) => el.getBoundingClientRect().x);
  const tabX = (name: RegExp | string) => tabs.getByRole('link', { name, exact: true }).evaluate((el) => el.getBoundingClientRect().x);
  await expect.poll(pillX).toBeCloseTo(await tabX('Today'), 0);
  await tabs.getByRole('link', { name: 'Courses' }).click();
  await expect.poll(pillX).toBeCloseTo(await tabX('Courses'), 0);
});

test('computers get Games in the top bar, lit while a Games screen is open', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'desktop only');
  await page.goto('./#/home');
  const link = page.locator('.cf-header').getByRole('link', { name: 'Games' });
  await expect(link).toBeVisible();
  await expect(link).not.toHaveAttribute('aria-current', 'page');
  await link.click();
  await expect(page).toHaveURL(/#\/games$/);
  await expect(link).toHaveAttribute('aria-current', 'page');
  await page.goto('./#/play');
  await expect(link).toHaveAttribute('aria-current', 'page');
});

test('the phone menu opens and closes, also with less motion', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('./#/home');
  const drawer = page.getByRole('dialog', { name: 'Main', exact: true });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(drawer).toBeVisible();
  await page.getByRole('button', { name: 'Close navigation' }).click();
  await expect(drawer).toHaveCount(0);

  await page.goto('./#/settings');
  await page.getByLabel('Reduce interface motion').check();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: 'Games' }).click();
  await expect(page).toHaveURL(/#\/games$/);
  await expect(drawer).toHaveCount(0);
});
