import { test, expect } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// The course gallery: every ready-made course by subject, a link straight to one course, and the
// way to suggest a new one.

test('the library offers only what is not in it yet, and leads to the gallery with all of them', async ({ page }) => {
  await page.goto('./#/library');
  const items = page.locator('.cf-catalog-item');
  await expect(items.first()).toBeVisible();
  const all = await items.count();
  const first = await items.first().getByRole('heading').textContent();
  await items.first().getByRole('button', { name: 'Add to my courses' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Unit 1');
  await page.goto('./#/library');
  await expect(items).toHaveCount(all - 1);
  await expect(page.getByRole('main').getByRole('heading', { name: first!, exact: true })).toHaveCount(1);
  await page.getByRole('link', { name: 'See all ready-made courses' }).click();
  await expect(items).toHaveCount(all);
  await expect(page.getByText('In your library', { exact: true })).toHaveCount(1);
});

test('filter the gallery by subject and add a course from it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/gallery');
  await expect(page.getByRole('heading', { name: 'Course gallery', level: 1 })).toBeVisible();
  const all = await page.locator('.cf-catalog-item').count();
  expect(all).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'Chess', exact: true }).click();
  await expect(page.locator('.cf-catalog-item')).toHaveCount(1);
  await expect(page.locator('.cf-catalog-item h3')).toHaveText('Chess: from improver to 1000');
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.locator('.cf-catalog-item')).toHaveCount(all);
  await expect(page.getByRole('link', { name: 'Suggest a course' })).toHaveAttribute('href', /issues\/new\?template=course\.yml/);
  expect(errors).toEqual([]);
});

test('a gallery link points at one course and the share button copies it', async ({ page, context, isMobile }) => {
  test.skip(isMobile, 'phones open the share sheet instead of copying');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/gallery/chess-to-1000');
  const item = page.locator('#catalog-chess-to-1000');
  await expect(item).toHaveClass(/cf-catalog-picked/);
  await expect(item).toBeInViewport();
  await item.getByTestId('gallery-share').click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#\/gallery\/chess-to-1000$/);
  await item.getByRole('button', { name: 'Add' }).first().click();
  await expect(page).toHaveURL(/#\/(unit|course)\/chess-to-1000/);
});

test('the Explore menu leads to the gallery', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Explore lives in the desktop header');
  await page.goto('./#/home');
  await page.getByText('Explore', { exact: true }).click();
  await page.getByRole('button', { name: 'Course gallery' }).click();
  await expect(page).toHaveURL(/#\/gallery$/);
});
