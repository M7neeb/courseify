import { test, expect } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// A course in a link: the sender copies a link, the receiver opens it in another browser, sees what
// it holds, and adds it with one tap. A cut-off link explains itself instead of failing.

const course = {
  schemaVersion: 2,
  id: 'linked',
  title: 'Linked course für alle',
  modules: [
    { id: 'm1', title: 'Unit', lessons: [{ id: 'l1', title: 'First lesson', blocks: [{ id: 'b1', type: 'text', markdown: 'Hello from a link.' }] }, { id: 'l2', title: 'Second', blocks: [] }] }
  ]
};

test('share a course as a link and add it in another browser', async ({ page, browser, context, baseURL, isMobile }) => {
  test.skip(isMobile, 'the phone share sheet cannot be driven in a test; the copy path is the same code');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'linked.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();

  await page.goto('./#/library');
  await page.locator('.course-more').first().locator('summary').click();
  await page.getByRole('button', { name: 'Share as link' }).first().click();
  await expect(page.getByText('Link copied.')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const link = text.match(/https?:\S+#\/add\/[A-Za-z0-9_-]+/)?.[0];
  expect(link, text).toBeTruthy();

  const friend = await browser.newContext({ baseURL });
  const other = await friend.newPage();
  const errors: string[] = [];
  other.on('pageerror', (e) => errors.push(e.message));
  await skipLeaderboardQuestion(other);
  await other.goto(link!);
  await expect(other.getByTestId('link-course-title')).toHaveText('Linked course für alle');
  await expect(other.getByText('1 units, 2 lessons')).toBeVisible();
  await expect(other.getByTestId('link-exists')).toHaveCount(0);
  await other.getByTestId('link-add').click();
  await expect(other.getByText('Hello from a link.')).toBeVisible();
  expect(other.url()).not.toContain('#/add/');
  await other.reload();
  await expect(other.getByText('Hello from a link.')).toBeVisible();
  expect(errors).toEqual([]);
  await friend.close();
});

test('a cut-off link says so and points to Import', async ({ page }) => {
  await page.goto('./#/add/AAAA-not-a-course');
  await expect(page.getByTestId('link-bad')).toContainText('cut off');
  await page.getByRole('link', { name: 'Go to Import' }).click();
  await expect(page).toHaveURL(/#\/import/);
});
