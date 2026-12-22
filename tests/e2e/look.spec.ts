import { expect, test, type Page } from '@playwright/test';
import { COLOR_THEMES } from '../../src/core/themes.ts';

async function settings(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(
    (patch) =>
      new Promise<void>((done) => {
        const open = indexedDB.open('course-app');
        open.onsuccess = () => {
          const kv = open.result.transaction('kv', 'readwrite').objectStore('kv');
          const get = kv.get('settings');
          get.onsuccess = () => (kv.put({ ...(get.result as object), ...patch }, 'settings').onsuccess = () => (open.result.close(), done()));
        };
      }),
    patch
  );
}

test('every theme has its own square for the day, and it fits the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date(2027, 1, 24, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const looks = new Set<string>();
  for (const theme of COLOR_THEMES) {
    // The longest date there is in German.
    await settings(page, { colorTheme: theme, uiLanguage: 'de' });
    await page.reload();
    const title = page.getByRole('heading', { level: 1 });
    await expect(title, theme).toHaveAccessibleName(/Mittwoch.*24.*Februar/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), theme).toBeLessThanOrEqual(0);
    looks.add(await page.locator('.cf-mast').evaluate((el) => {
      const number = el.querySelector('.cf-mast-number')!;
      const [a, b] = [getComputedStyle(el), getComputedStyle(number)];
      return [a.display, a.backgroundImage, a.backgroundColor, a.textAlign, a.borderTopWidth, a.borderBottomWidth, b.fontSize, b.color, b.backgroundColor, b.borderRadius].join('|');
    }));
  }
  expect(looks.size).toBe(COLOR_THEMES.length);
});

test('the bar at the bottom shows every name whole in every theme and language', async ({ page }) => {
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const [width, uiLanguage] of [[320, 'en'], [320, 'de'], [375, 'en'], [390, 'en'], [402, 'en']] as const) {
    await page.setViewportSize({ width, height: 700 });
    for (const theme of COLOR_THEMES) {
      await settings(page, { colorTheme: theme, uiLanguage });
      await page.reload();
      await expect(page.locator('.cf-tab-label').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const cut = await page.locator('.cf-tab-label').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
      expect(cut, `${theme} ${uiLanguage} ${width}`).toEqual([]);
    }
  }
});

test('answers in a quiz have an outline that can be seen, also at night', async ({ page }) => {
  await page.goto('./#/import');
  const question = { id: 'q', kind: 'multiple-choice', prompt: 'Pick one', options: ['Right', 'Wrong'], answer: 0, hint: 'h', explanation: 'e' };
  const course = { schemaVersion: 2, kind: 'course', id: 'c', title: 'Course', description: 'd', language: 'en', version: '1.0', modules: [{ id: 'm', title: 'Unit', lessons: [{ id: 'l', title: 'Lesson', blocks: [{ id: 'b', type: 'quiz', questions: [question] }] }] }] };
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Course”.')).toBeVisible();
  for (const theme of ['light', 'dark']) {
    await settings(page, { colorTheme: 'rosewood', theme });
    await page.goto('./#/course/c/l');
    await page.reload();
    const ratio = await page.locator('.option').first().evaluate((el) => {
      const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const lum = (color: string) => {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const s = getComputedStyle(el);
      const [a, b] = [lum(s.borderTopColor), lum(s.backgroundColor)].sort((x, y) => y - x) as [number, number];
      return (a + 0.05) / (b + 0.05);
    });
    expect(ratio, theme).toBeGreaterThan(1.9);
  }
});
