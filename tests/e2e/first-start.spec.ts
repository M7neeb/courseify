import { expect, test } from '@playwright/test';

test.describe('a device set to German', () => {
  test.use({ locale: 'de-DE' });
  test('starts in German, and a choice made later stays', async ({ page }) => {
    await page.goto('./#/grades');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Noten');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await page.goto('./#/settings');
    await page.locator('select:has(option[value="de"])').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('a device set to French', () => {
  test.use({ locale: 'fr-FR' });
  test('starts in English', async ({ page }) => {
    await page.goto('./#/grades');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grades');
  });
});
