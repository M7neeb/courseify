import { test, expect, type Page } from '@playwright/test';

// The Settings page: its section menu, the "Saved" note, and changes that last.

async function storedSettings(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('settings');
          get.onsuccess = () => {
            resolve(get.result);
            req.result.close();
          };
        };
      })
  );
}

test('the section menu leads to each section', async ({ page }) => {
  await page.goto('./#/settings');
  const menu = page.getByRole('navigation', { name: 'Settings sections' });
  await expect(menu.getByRole('button')).toHaveCount(10);
  await menu.getByRole('button', { name: 'Your data' }).click();
  await expect(page.locator('#settings-data')).toBeInViewport();
  await expect(page.locator('#settings-data legend')).toBeFocused();
  await expect(menu.getByRole('button', { name: 'Your data' })).toHaveAttribute('aria-current', 'true');
  // No sideways scrolling, even with the menu wider than a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('a change says "Saved", is stored and is still there after a reload', async ({ page }) => {
  await page.goto('./#/settings');
  const note = page.locator('.cf-save-state');
  await expect(note).toHaveText('');
  await page.getByLabel('Reduce interface motion').check();
  await expect(note).toHaveText('Saved');
  expect((await storedSettings(page)).reduceMotion).toBe(true);
  // The note goes away again by itself.
  await expect(note).toHaveText('', { timeout: 5000 });

  await page.reload();
  await expect(page.getByLabel('Reduce interface motion')).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', 'true');

  // Twice in a row: the second change is saved too, and the first one is kept.
  await page.getByLabel('Light or dark').selectOption('light');
  await expect(note).toHaveText('Saved');
  await page.locator('[data-theme-tile="rosewood"]').click();
  await expect(note).toHaveText('Saved');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'rosewood');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByLabel('Reduce interface motion')).toBeChecked();
});

test('settings saved under an old theme name still open, in the theme that replaced it', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.locator('[data-theme-tile]').first()).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.open('course-app');
        req.onsuccess = () => {
          const store = req.result.transaction('kv', 'readwrite').objectStore('kv');
          const get = store.get('settings');
          get.onsuccess = () => {
            store.put({ ...get.result, colorTheme: 'ocean' }, 'settings').onsuccess = () => {
              req.result.close();
              resolve();
            };
          };
        };
      })
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'sea');
  await expect(page.locator('[data-theme-tile="sea"]')).toHaveAttribute('aria-pressed', 'true');
});

test('older releases are folded away in What\'s new', async ({ page }) => {
  await page.goto('./#/settings');
  // The version number leads to the release notes.
  await page.getByRole('button', { name: /^Version / }).click();
  const section = page.locator('#settings-whats-new');
  await expect(section).toBeInViewport();
  await expect(section.locator(':scope > .changelog > li')).toHaveCount(1);
  const older = section.locator('details.cf-changelog-older');
  await expect(older).not.toHaveAttribute('open', '');
  await older.locator('summary').click();
  await expect(older.locator('.changelog > li').first()).toBeVisible();
});

test('on a phone Settings starts with a list, one part at a time, and back leads to the list', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone only');
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Show as a list' }).click();
  await expect(page.locator('.cf-settings-section:visible')).toHaveCount(0);
  await page.getByRole('link', { name: /^Reminders/ }).click();
  await expect(page).toHaveURL(/#\/settings\/section\/reminders$/);
  await expect(page.locator('.cf-settings-section:visible')).toHaveCount(1);
  await page.goBack();
  await page.getByRole('link', { name: /^Your data/ }).click();
  await expect(page.getByTestId('sync-card')).toBeVisible();
  // It stays a list after reopening, and a changed option is kept.
  await page.goto('./#/settings/section/appearance');
  await page.reload();
  await page.getByLabel('Reduce interface motion').check();
  await expect.poll(async () => (await storedSettings(page)).reduceMotion).toBe(true);
  await page.getByRole('link', { name: 'All settings' }).click();
  await expect(page.getByRole('link', { name: /^Appearance/ })).toBeVisible();
  await page.getByRole('button', { name: 'Show everything on one page' }).click();
  await expect(page.locator('.cf-settings-section:visible').nth(5)).toBeVisible();
});

test('the list of settings on a phone says what is in every part', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addInitScript(() => localStorage.removeItem('courseify.settingsWhole'));
  await page.goto('./#/settings');
  await expect(page.getByRole('main').getByText('Claude or ChatGPT, key and model')).toBeVisible();
  // A missing text shows as its key.
  await expect(page.getByText(/^settings\.\w/)).toHaveCount(0);
});
