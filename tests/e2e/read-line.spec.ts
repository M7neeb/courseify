import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The thin line under the header fills as a lesson is scrolled.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

const filled = (page: Page) =>
  page.locator('.cf-read-line').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

async function scrollTo(page: Page, part: number) {
  await page.evaluate((k) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * k), part);
  await page.waitForTimeout(100);
}

for (const reduced of [false, true]) {
  test(`the reading line follows the scroll${reduced ? ' with Reduce motion on too' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 500 });
    await importCourse(page);
    if (reduced) {
      await page.goto('./#/settings');
      await page.getByLabel('Reduce interface motion').check();
    }
    await page.goto('./#/course/new-kinds/m1-l1');
    await expect(page.locator('.cf-lesson-page')).toBeVisible();
    const line = page.locator('.cf-read-line');
    await expect(line).toBeAttached();

    // The line catches up with the scroll a frame or two later (WebKit can take longer).
    await scrollTo(page, 0);
    await expect.poll(() => filled(page)).toBeLessThan(0.02);
    await scrollTo(page, 0.5);
    // Pictures can still be loading and make the page longer, so the line is checked against
    // where the page really is.
    const scrolled = () => page.evaluate(() => scrollY / (document.documentElement.scrollHeight - innerHeight));
    await expect.poll(async () => Math.abs((await filled(page)) - (await scrolled()))).toBeLessThan(0.03);
    expect(await filled(page)).toBeGreaterThan(0.2);
    expect(await filled(page)).toBeLessThan(0.8);
    await scrollTo(page, 1);
    await expect.poll(() => filled(page)).toBeGreaterThan(0.98);

    // It sits right under the header.
    const header = (await page.locator('.cf-header').boundingBox())!;
    const box = (await line.boundingBox())!;
    expect(Math.abs(box.y - (header.y + header.height))).toBeLessThanOrEqual(2);
  });
}
