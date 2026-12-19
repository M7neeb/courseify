import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Points on Home count up from what was there last time, and only when they changed.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

async function earnPoints(page: Page) {
  await page.goto('./#/course/new-kinds/m1-l1');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  const pic = page.locator('.hotspot-pic');
  await pic.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = (await pic.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.2);
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.locator('.question[data-state="right"]')).toBeVisible();
}

/** Every number the points showed from now on. */
async function watchPoints(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { pointsSeen: string[] }).pointsSeen = seen;
    new MutationObserver(() => {
      const el = document.querySelector('.cf-points .cf-countup');
      if (el && seen.at(-1) !== el.textContent) seen.push(el.textContent ?? '');
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
}
const seenPoints = (page: Page) => page.evaluate(() => (window as unknown as { pointsSeen: string[] }).pointsSeen);

test('points count up on Home after a lesson, and stay still when nothing changed', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/home');
  const points = page.locator('.cf-points');
  await expect(points).toHaveText('0');

  await earnPoints(page);
  await watchPoints(page);
  await page.goto('./#/home');
  await expect(points).not.toHaveText('0');
  // Wait until the number stops moving: two reads in a row agree. (Comparing with the first read
  // failed under load, when that read was taken halfway through the count.)
  let previous = -1;
  await expect
    .poll(async () => {
      const now = Number((await points.textContent())!.replace(/\D/g, ''));
      const still = now === previous;
      previous = now;
      return still;
    }, { intervals: [300] })
    .toBe(true);
  await page.waitForTimeout(1300);
  const end = Number((await points.textContent())!.replace(/\D/g, ''));
  const seen = (await seenPoints(page)).map((s) => Number(s.replace(/\D/g, '')));
  // It went through numbers between the old and the new total, and ended exactly on it.
  expect(seen[0]).toBe(0);
  expect(seen.some((n) => n > 0 && n < end)).toBe(true);
  expect(seen.at(-1)).toBe(end);

  // Opening Home again with the same points does not count.
  await page.goto('./#/library');
  await watchPoints(page);
  await page.goto('./#/home');
  await expect(points).toHaveText(String(end));
  await page.waitForTimeout(400);
  expect(await seenPoints(page)).toEqual([String(end)]);
});

test('with Reduce motion on, the new number shows at once', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/settings');
  await page.getByLabel('Reduce interface motion').check();
  await page.goto('./#/home');
  await expect(page.locator('.cf-points')).toHaveText('0');
  await earnPoints(page);
  await watchPoints(page);
  await page.goto('./#/home');
  await expect(page.locator('.cf-points')).not.toHaveText('0');
  await page.waitForTimeout(400);
  const seen = await seenPoints(page);
  expect(seen.length).toBe(1);
  expect(seen[0]).not.toBe('0');
});
