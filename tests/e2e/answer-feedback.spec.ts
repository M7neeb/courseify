import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Right and wrong answers: a drawn tick or cross, a short shake on a wrong try, and a buzz when
// the learner turned it on.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

async function tapHotspot(page: Page, x: number, y: number) {
  const pic = page.locator('.hotspot-pic');
  await pic.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = (await pic.boundingBox())!;
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
  await page.getByRole('button', { name: 'Check', exact: true }).click();
}

async function openHotspot(page: Page) {
  await page.goto('./#/course/new-kinds/m1-l1');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.locator('.hotspot-pic')).toBeVisible();
}

test('a wrong try shakes the card and draws a cross; a right one draws a tick', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { shakes: string[] }).shakes = seen;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, frames, options) {
      if (this.classList.contains('question')) seen.push(JSON.stringify(frames));
      return animate.call(this, frames, options);
    };
  });
  await importCourse(page);
  await openHotspot(page);

  await tapHotspot(page, 0.85, 0.5);
  await expect(page.locator('.question[data-state="wrong"] .mark-cross')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { shakes: string[] }).shakes.length)).toBe(1);

  // Checking another wrong answer shakes again.
  await tapHotspot(page, 0.15, 0.85);
  await expect.poll(() => page.evaluate(() => (window as unknown as { shakes: string[] }).shakes.length)).toBe(2);

  await tapHotspot(page, 0.5, 0.2);
  const tick = page.locator('.question[data-state="right"] .mark-tick');
  await expect(tick).toBeVisible();
  // The stroke finishes drawing.
  await expect.poll(() => tick.locator('path').evaluate((p) => getComputedStyle(p).strokeDashoffset)).toBe('0px');
});

test('with reduced motion nothing shakes and the marks show at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await importCourse(page);
  await openHotspot(page);
  await tapHotspot(page, 0.85, 0.5);
  const cross = page.locator('.mark-cross path').first();
  await expect(cross).toBeVisible();
  expect(await cross.evaluate((p) => getComputedStyle(p).strokeDashoffset)).toBe('0px');
  expect(await page.evaluate(() => document.querySelector('.question')!.getAnimations().length)).toBe(0);
});

test('the buzz is off by default and follows the setting', async ({ page }) => {
  await page.addInitScript(() => {
    const calls: unknown[] = [];
    (window as unknown as { buzzes: unknown[] }).buzzes = calls;
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p: unknown) => { calls.push(p); return true; } });
  });
  await importCourse(page);
  await openHotspot(page);
  await tapHotspot(page, 0.85, 0.5);
  await expect(page.locator('.question[data-state="wrong"]')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { buzzes: unknown[] }).buzzes)).toEqual([]);

  await page.goto('./#/settings');
  const box = page.getByLabel('Short buzz on right and wrong answers (phones only)');
  await box.check();
  // The setting is kept after a reload.
  await page.reload();
  await expect(page.getByLabel('Short buzz on right and wrong answers (phones only)')).toBeChecked();

  await openHotspot(page);
  await tapHotspot(page, 0.5, 0.2);
  await expect(page.locator('.question[data-state="right"]')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { buzzes: unknown[] }).buzzes)).toEqual([12]);
});
