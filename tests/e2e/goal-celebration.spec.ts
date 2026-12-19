import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));

test('the daily goal confetti plays once a day; the note stays', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.evaluate(async () => {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('course-app');
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction('activity', 'readwrite');
    tx.objectStore('activity').put({ day, correct: 50, lessons: 2, xp: 500 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByText(/Daily goal reached/)).toBeVisible();
  await expect(page.locator('.confetti-piece').first()).toBeAttached();
  // Once fallen, the pieces leave the page even while Home stays open.
  await expect(page.locator('.confetti-piece')).toHaveCount(0, { timeout: 4000 });
  await page.goto('./#/library');
  await page.goto('./#/');
  await expect(page.getByText(/Daily goal reached/)).toBeVisible();
  await expect(page.locator('.confetti-piece')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Daily goal reached/)).toBeVisible();
  await expect(page.locator('.confetti-piece')).toHaveCount(0);
});
