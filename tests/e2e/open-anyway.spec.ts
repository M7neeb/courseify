import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Whoever has a test on unit 3 next week can open it without going through units 1 and 2 first.

const maths = fileURLToPath(new URL('../../courses/mathe-funktionen.json', import.meta.url));

test('a locked unit opens anyway, and can be locked again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(maths);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(/Imported/)).toBeVisible();

  await page.goto('./#/unit/mathe-funktionen/m3');
  await expect(page.getByRole('button', { name: 'Die pq-Formel' })).toHaveCount(0);
  await page.getByRole('note').getByRole('button', { name: 'Open it anyway' }).click();
  await expect(page.getByText('Everything in this course is open now.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('note').getByRole('button', { name: 'Open it anyway' })).toBeVisible();

  // The same from inside a lesson, and it stays open.
  await page.goto('./#/course/mathe-funktionen/m3-l1');
  await expect(page.getByRole('region', { name: 'Locked' })).toBeVisible();
  await page.getByRole('button', { name: 'Open it anyway' }).click();
  await expect(page.locator('.cf-lesson-page')).toBeVisible();
  await expect(page.getByText('Builds on the unit before, which is not solid yet.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Locked' })).toHaveCount(0);

  // On a phone the languages are two letters, still read out in full.
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.getByText('basic parabola', { exact: false }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
