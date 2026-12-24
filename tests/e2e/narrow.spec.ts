import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

// The smallest phones still in use are 360 px wide (320 with large text). Nothing may hide off
// the side of the screen there: a page that scrolls sideways or a tab you cannot see is a bug.
test.use({ viewport: { width: 360, height: 740 } });

for (const route of ['home', 'library', 'review', 'stats', 'drills', 'games', 'play', 'play/puzzles', 'play/rush', 'play/daily', 'play/games', 'play/endgames', 'settings', 'prompt', 'import', 'profile', 'my-cards', 'calendar', 'school', 'subjects', 'homework', 'timetable', 'grades', 'notes', 'focus', 'session', 'tests', 'drills/nback', 'drills/sprint', 'drills/resistor', 'notebook', 'notebook/et', 'formulas', 'formulas/pq', 'formulas/drop-3', 'formulas/video', 'gallery', 'calc', 'calc/subnet', 'calc/logic', 'calc/ipv6', 'drills/commas', 'drills/verbs', 'course/deutsch-schreiben-analysieren/m1-l1']) {
  test(`#/${route} does not scroll sideways on a 360 px phone`, async ({ page }) => {
    await page.goto(`./#/${route}`);
    await expect(page.locator('main')).toBeVisible();
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('with 320 px, as with large text, long German course names still break', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const route of ['gallery', 'gallery/mathe-funktionen', 'calc', 'my-cards', 'profile']) {
    await page.goto(`./#/${route}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(320);
  }
});

test('a long course title makes no page of the course wider than the phone', async ({ page }) => {
  const course = JSON.parse(await readFile(fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url)), 'utf8')) as Record<string, unknown>;
  await page.goto('./#/import');
  await page.getByLabel('Or paste it here').fill(JSON.stringify({ ...course, title: 'Electrical engineering: power, effective values and the dimensioning of cables' }));
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(/^Imported/)).toBeVisible();
  for (const route of ['cards/networking-basics', 'sheet/networking-basics', 'sheet/networking-basics/m1', 'unit/networking-basics/m1', 'course/networking-basics/m1-l1', 'exercise/networking-basics/m1-l1', 'challenge/networking-basics', 'exam/networking-basics']) {
    await page.goto(`./#/${route}`);
    const crumbs = page.locator('.cf-breadcrumb');
    await expect(crumbs, route).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), route).toBeLessThanOrEqual(0);
    // Shortened with dots, not cut off at the edge.
    expect(await crumbs.evaluate((el) => el.scrollWidth - el.clientWidth), route).toBeLessThanOrEqual(0);
  }
});

test('every chess tab is fully on screen on a 360 px phone, in English and German', async ({ page }) => {
  for (const lang of ['en', 'de']) {
    await page.goto('./#/play/endgames');
    if (lang === 'de') {
      await page.goto('./#/settings');
      await page.getByLabel('App language').selectOption('de');
      await page.goto('./#/play/endgames');
      await expect(page.locator('.cf-chess-tabs a').first()).toHaveText('Gegen Bots');
    }
    const tabs = page.locator('.cf-chess-tabs a');
    await expect(tabs).toHaveCount(5);
    for (const box of await tabs.evaluateAll((links) => links.map((a) => a.getBoundingClientRect().toJSON()))) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(360);
    }
    const nav = page.locator('.cf-chess-tabs');
    expect(await nav.evaluate((n) => n.scrollWidth - n.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test('every entry of the profile menu can be reached on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./#/homework');
  await page.locator('.cf-user summary').click();
  // A real click fails while the bottom bar covers the entry.
  await page.locator('.cf-user-menu').getByRole('link', { name: 'Trash' }).click({ timeout: 5000 });
  await expect(page).toHaveURL(/#\/trash$/);
});

test('the Explore menu fits a laptop screen and scrolls to its last course', async ({ page }) => {
  const sample = JSON.parse(await readFile(fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url)), 'utf8')) as object;
  const courses = Array.from({ length: 40 }, (_, i) => ({ ...sample, id: `course-${i}`, title: `Course ${i}`, subject: `Subject ${i}` }));
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.goto('./#/import');
  await page.getByLabel('Or paste it here').fill(JSON.stringify({ kind: 'course-app-backup', schemaVersion: 2, courses }));
  await page.getByRole('button', { name: 'Check' }).click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('main').getByText('Backup restored.')).toBeVisible();
  await page.locator('.cf-explore summary').click();
  const panel = page.locator('.cf-explore-panel');
  await expect.poll(() => panel.evaluate((el) => el.scrollHeight)).toBeGreaterThan(700);
  await panel.hover({ position: { x: 100, y: 100 } });
  await page.mouse.wheel(0, 9000);
  await expect(panel.getByRole('button', { name: 'Create a course' })).toBeInViewport();
});

test('nothing flies across the bottom bar while the page changes', async ({ page }) => {
  await page.goto('./#/home');
  await expect(page.locator('.cf-tabbar')).toBeVisible();
  // Its own layer in the change of pages, above the course titles that move.
  expect(await page.locator('.cf-tabbar').evaluate((el) => getComputedStyle(el).getPropertyValue('view-transition-name'))).toBe('cf-tabbar');
});

test('the menu of the last course can be reached to its end', async ({ page }) => {
  const sample = JSON.parse(await readFile(fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url)), 'utf8')) as object;
  const courses = Array.from({ length: 8 }, (_, i) => ({ ...sample, id: `course-${i}`, title: `Course ${i}`, subject: `Subject ${i}` }));
  await page.goto('./#/import');
  await page.getByLabel('Or paste it here').fill(JSON.stringify({ kind: 'course-app-backup', schemaVersion: 2, courses }));
  await page.getByRole('button', { name: 'Check' }).click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('main').getByText('Backup restored.')).toBeVisible();
  await page.goto('./#/library');
  for (const n of [0, 7]) {
    const row = page.locator('.course-row', { hasText: `Course ${n}` });
    const more = row.getByLabel('More course actions');
    await more.scrollIntoViewIfNeeded();
    await more.click();
    // Between the two bars, whichever way it opens.
    const inside = () => row.locator('.course-menu').evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.top >= document.querySelector('.cf-header')!.getBoundingClientRect().bottom && box.bottom <= document.querySelector('.cf-tabbar')!.getBoundingClientRect().top;
    });
    await expect.poll(inside, `Course ${n}`).toBe(true);
    // A real click fails while something covers it.
    await row.getByRole('button', { name: 'Delete' }).click({ trial: true, timeout: 5000 });
    await more.click();
  }
});

test('the line at the top of a unit names the course and leaves the subject out', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url)));
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(/^Imported/)).toBeVisible();
  await page.goto('./#/unit/networking-basics/m1');
  await expect(page.locator('.cf-breadcrumb').getByRole('button', { name: 'Networking basics' })).toBeVisible();
  await expect(page.locator('.cf-crumb-subject')).toBeHidden();
});

test('the end of a lesson leads on, without a hint about keys a phone does not have', async ({ page, isMobile }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url)));
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(/^Imported/)).toBeVisible();
  await page.goto('./#/course/networking-basics/m1-l1');
  const nav = page.locator('.cf-lesson-nav');
  const [button, row] = [await nav.locator('.cf-btn-primary').boundingBox(), await nav.boundingBox()];
  expect(button!.width).toBeGreaterThan(row!.width * 0.95);
  await expect(page.locator('.cf-shortcuts')).toBeVisible({ visible: !isMobile });
});

test('the starting points of a new course are one line each, and the picked one says what it does', async ({ page }) => {
  await page.goto('./#/prompt');
  const points = page.locator('.cf-preset');
  await expect(points.first()).toBeVisible();
  const maths = points.filter({ has: page.getByText('Maths', { exact: true }) });
  const about = maths.locator('.cf-preset-desc');
  expect((await maths.boundingBox())!.height).toBeLessThan(60);
  // Hidden from sight only: a screen reader still hears it.
  await expect(maths).toHaveAccessibleName(/^Maths .{10,}/);
  await maths.click();
  await expect(maths).toHaveAttribute('aria-pressed', 'true');
  expect((await about.boundingBox())!.height).toBeGreaterThan(15);
});
