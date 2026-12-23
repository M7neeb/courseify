import { expect, test } from '@playwright/test';

// The library as a shelf: a picture for every course, one subject at a time, menus that stay on screen.

test('the library shows courses with pictures, and one subject at a time', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/gallery');
  const items = page.locator('.cf-catalog-item');
  await expect(items.first()).toBeVisible();
  const n = await items.count();
  for (let i = 0; i < 8; i += 1) {
    await items.nth(i).getByRole('button', { name: 'Add to my courses' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Unit 1');
    await page.goto('./#/gallery');
    await expect(items).toHaveCount(n);
  }
  await page.goto('./#/library');
  const rows = page.locator('.course-row');
  await expect(rows).toHaveCount(8);
  await expect(rows.locator('.cf-art svg')).toHaveCount(8);

  const filter = page.getByRole('group', { name: 'Subjects' });
  await filter.getByRole('button', { name: /^Mathematik/ }).click();
  await expect(rows).toHaveCount(1);
  // Pressed again it lets go.
  await filter.getByRole('button', { name: /^Mathematik/ }).click();
  await expect(rows).toHaveCount(8);

  // The search narrows it too, and a subject that is gone from the list does not hide the rest.
  await filter.getByRole('button', { name: /^Chess/ }).click();
  await page.getByPlaceholder('Title, subject, level, or tag').fill('netz');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Netzwerke');
  await page.getByPlaceholder('Title, subject, level, or tag').fill('');

  await filter.getByRole('button', { name: /^All/ }).click();
  for (const row of await rows.all()) {
    const summary = row.locator('.course-more summary');
    await summary.click();
    const box = (await row.locator('.course-menu').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await summary.click();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // The whole card opens the course.
  await rows.last().click({ position: { x: 30, y: 30 } });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Unit 1');
  expect(errors).toEqual([]);
});

test('on a phone the gallery says two lines about a course and the rest when asked', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./#/gallery');
  const item = page.locator('.cf-catalog-item').nth(1);
  const text = item.locator('.cf-catalog-summary p');
  const short = (await text.boundingBox())!.height;
  await item.getByRole('button', { name: 'More about it' }).click();
  expect((await text.boundingBox())!.height).toBeGreaterThan(short + 10);
  await item.getByRole('button', { name: 'Show less' }).click();
  expect((await text.boundingBox())!.height).toBe(short);
});
