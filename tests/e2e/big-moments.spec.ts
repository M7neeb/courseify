import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Full-screen celebrations only for streak milestones and a finished course, each once.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

/** Puts a study day into each of the last `days` days, today included. */
async function seedStreak(page: Page, days: number) {
  await page.evaluate(async (n) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('course-app');
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction('activity', 'readwrite');
    for (let i = 0; i < n; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      tx.objectStore('activity').put({ day, correct: 5, lessons: 1, xp: 30 });
    }
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, days);
}

async function finishCourse(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('course-app');
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction('progress', 'readwrite');
    const store = tx.objectStore('progress');
    const old = await new Promise<Record<string, unknown> | undefined>((r) => {
      const get = store.get('new-kinds');
      get.onsuccess = () => r(get.result as Record<string, unknown> | undefined);
    });
    store.put({ answers: {}, videoOverrides: {}, ...old, courseId: 'new-kinds', completedLessons: ['m1-l1', 'm1-l2', 'm1-l3', 'm1-l4'] });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
}

const dialog = (page: Page) => page.getByRole('dialog');

test('day 7 of a streak gets one celebration that closes with Continue', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await seedStreak(page, 7);
  await page.reload();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole('heading', { name: '7 days in a row' })).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Continue' }).click();
  await expect(dialog(page)).toHaveCount(0);
  // The same milestone is not also announced as a toast.
  await expect(page.getByText(/Milestone reached/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(dialog(page)).toHaveCount(0);
});

test('finishing every lesson of a course is celebrated once, and Escape closes it', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await finishCourse(page);
  await page.reload();
  await expect(dialog(page).getByRole('heading', { name: 'Course finished' })).toBeVisible();
  await expect(dialog(page)).toContainText('New question kinds');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await page.goto('./#/library');
  await page.goto('./#/home');
  await page.waitForTimeout(300);
  await expect(dialog(page)).toHaveCount(0);
});

test('a long streak from before the update is not replayed', async ({ page }) => {
  await importCourse(page);
  await seedStreak(page, 40);
  // Reload first so the app starts with the 40 days already stored, as after an update.
  await page.reload();
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(dialog(page)).toHaveCount(0);
});

test('with celebrations off nothing pops up', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await page.goto('./#/settings');
  const box = page.getByLabel(/celebrat/i).first();
  await box.uncheck();
  await seedStreak(page, 7);
  await page.goto('./#/home');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(dialog(page)).toHaveCount(0);
});
