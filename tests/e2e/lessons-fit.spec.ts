import { expect, test } from '@playwright/test';

// Long SQL lines, formulas and German compounds used to push whole lessons off the side of a phone.
test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 320, height: 640 } });

test('no page of a built-in course is wider than a small phone', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./#/library');
  await expect(page.getByRole('main').getByRole('heading', { name: 'Das Pflichtenheft verstehen', exact: true }).first()).toBeVisible();
  const pages = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open('course-app');
      open.onsuccess = () => done(open.result);
    });
    type C = { id: string; modules: { id: string; lessons: { id: string; blocks: unknown[] }[] }[] };
    const courses = await new Promise<C[]>((done) => {
      const all = db.transaction('courses').objectStore('courses').getAll();
      all.onsuccess = () => done(all.result as C[]);
    });
    const kv = db.transaction('kv', 'readwrite').objectStore('kv');
    await new Promise((done) => {
      const get = kv.get('settings');
      get.onsuccess = () => (kv.put({ ...(get.result as object), uiLanguage: 'de', gatingMode: 'free' }, 'settings').onsuccess = done);
    });
    db.close();
    // Every unit, and the lessons that hold code or formulas.
    return courses.flatMap((c) => c.modules.flatMap((m) => [`unit/${c.id}/${m.id}`, ...m.lessons.filter((l) => /```|\$|SELECT/.test(JSON.stringify(l.blocks))).map((l) => `course/${c.id}/${l.id}`)]));
  });
  expect(pages.length).toBeGreaterThan(60);
  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  const wide: string[] = [];
  for (const path of pages) {
    await page.evaluate((path) => (location.hash = `#/${path}`), path);
    await page.waitForTimeout(90);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(path);
  }
  expect(wide).toEqual([]);
});
