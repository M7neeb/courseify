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
