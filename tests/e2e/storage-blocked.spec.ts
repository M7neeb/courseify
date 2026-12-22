import { test, expect } from '@playwright/test';

// Some private windows refuse IndexedDB. The app must say so instead of looking like an empty library.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window.IDBFactory.prototype, 'open', {
      value() {
        throw new DOMException('blocked', 'SecurityError');
      }
    });
  });
});

for (const route of ['home', 'library'] as const) {
  test(`${route} explains that storage is blocked`, async ({ page }) => {
    await page.goto(route === 'home' ? './' : './#/library');
    const alert = page.locator('.cf-storage-problem');
    await expect(alert).toBeVisible();
    await expect(alert.getByRole('heading', { name: 'Your browser is not letting Courseify save anything' })).toBeVisible();
    await expect(page.getByRole('main').getByText(/^No courses yet/).filter({ visible: true })).toHaveCount(0);
    await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
}

for (const route of ['my-cards', 'calendar', 'school', 'homework', 'timetable', 'grades'] as const) {
  test(`${route} says that nothing can be saved`, async ({ page }) => {
    await page.goto(`./#/${route}`);
    await expect(page.getByRole('main').getByRole('alert')).toContainText('storage');
  });
}

test('a test still runs to its result, and says that it is not kept', async ({ page }) => {
  await page.goto('./#/tests');
  await expect(page.getByRole('alert').filter({ hasText: 'results are gone' })).toBeVisible();
  await page.goto('./#/tests/sure/run');
  for (let i = 0; i < 30; i++) {
    await expect(page.getByText(`${i + 1} of 30`)).toBeVisible();
    await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
    await page.getByRole('button', { name: '50 %', exact: true }).click();
  }
  await expect(page.getByText(/On average you were 50 % sure/)).toBeVisible();
});
