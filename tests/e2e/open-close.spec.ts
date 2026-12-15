import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Menus, dialogs and the toast rise in on the shared ease, and stay still with reduced motion.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

const moving = (page: Page, selector: string) =>
  page.evaluate((sel) => document.querySelector(sel)?.getAnimations().length ?? -1, selector);

// Notes how many animations a new toast has one frame after it appears: by the time a test step
// could look, its entrance may already be over.
async function watchToasts(page: Page) {
  await page.addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { toastMotion: number[] }).toastMotion = seen;
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) {
        if (n instanceof HTMLElement && n.classList.contains('toast')) requestAnimationFrame(() => seen.push(n.getAnimations().length));
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

async function deleteFromLibrary(page: Page) {
  await page.goto('./#/library');
  await page.getByLabel('More course actions').first().click();
  const menu = page.locator('.course-more[open] .course-menu');
  await expect(menu).toBeVisible();
  const menuMoving = await moving(page, '.course-more[open] .course-menu');
  page.once('dialog', (d) => void d.accept());
  await menu.getByRole('button', { name: 'Delete' }).click();
  const toast = page.locator('.toast');
  await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as { toastMotion: number[] }).toastMotion.length)).toBe(1);
  const toastMoving = await page.evaluate(() => (window as unknown as { toastMotion: number[] }).toastMotion[0]);
  return { menuMoving, toastMoving };
}

test('the course menu and the toast arrive with motion, and the toast still works', async ({ page }) => {
  await watchToasts(page);
  await importCourse(page);
  const { menuMoving, toastMoving } = await deleteFromLibrary(page);
  expect(menuMoving).toBeGreaterThan(0);
  expect(toastMoving).toBeGreaterThan(0);
  await page.locator('.toast').getByRole('button', { name: 'Dismiss' }).click();
  // While it fades out it no longer catches taps meant for what is underneath.
  const leaving = page.locator('.toast');
  if (await leaving.count()) expect(await leaving.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('with reduced motion the menu and the toast just appear', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchToasts(page);
  await importCourse(page);
  const { menuMoving, toastMoving } = await deleteFromLibrary(page);
  expect(menuMoving).toBe(0);
  expect(toastMoving).toBe(0);
  expect(await page.locator('.toast').evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
});

test('the shortcuts dialog fades in and out', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard only');
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'My courses' })).toBeVisible();
  await page.keyboard.press('?');
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog).toBeVisible();
  expect(await moving(page, 'dialog.cf-keys')).toBeGreaterThan(0);
  await expect.poll(() => dialog.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
