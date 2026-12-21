import { test, expect } from '@playwright/test';

// The Tests pages: the hub with the IQ test card, the test's intro with the age question, and the
// About page.

test('the Tests hub lists the IQ test', async ({ page }) => {
  await page.goto('./#/tests');
  await expect(page.getByRole('heading', { level: 1, name: 'Tests' })).toBeVisible();
  const card = page.getByTestId('iq-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('5 parts');
  await card.getByRole('link', { name: /IQ test/ }).click();
  await expect(page).toHaveURL(/#\/tests\/iq$/);
});

test('the intro asks for an age band before the test can start', async ({ page }) => {
  await page.goto('./#/tests/iq');
  await expect(page.getByRole('heading', { level: 1, name: 'IQ test' })).toBeVisible();
  const age = page.getByLabel('Your age');
  await expect(age).toBeVisible();
  const start = page.getByRole('button', { name: 'Start the test' });
  await expect(start).toBeDisabled();
  await age.selectOption('25-39');
  await expect(start).toBeEnabled();
});

test('About this test opens from the intro and names its sources', async ({ page }) => {
  await page.goto('./#/tests/iq');
  await page.getByRole('link', { name: 'About this test' }).click();
  await expect(page).toHaveURL(/#\/tests\/iq\/about$/);
  await expect(page.getByRole('heading', { level: 1, name: 'About this test' })).toBeVisible();
  await expect(page.getByText(/Carpenter, Just and Shell/)).toBeVisible();
});

test('the Tests pages fit a 320 px phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const hash of ['#/tests', '#/tests/iq', '#/tests/iq/about']) {
    await page.goto('./' + hash);
    await expect(page.locator('h1')).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(wide, hash).toBe(false);
  }
});

test('the Tests pages carry their own area mark', async ({ page }) => {
  await page.goto('./#/tests');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.area)).toBe('tests');
  await page.goto('./#/home');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBeNull();
});
