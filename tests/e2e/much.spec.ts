import { expect, test, type Page } from '@playwright/test';

// As much as a real school sends: dozens of tasks and files, and a mailbox full of newsletters.

const at = '2027-01-01T10:00:00.000Z';
const now = new Date(2027, 0, 12, 15);
const day = (n: number) => {
  const d = new Date(2027, 0, 12 + n, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const task = (id: string, subject: string, due: string, more = {}) => ({ id, kind: 'homework', subject, text: `Sheet ${id}`, due, detail: 'Hand it in as a PDF.', createdAt: at, changedAt: at, ...more });
const link = (id: string) => `https://moodle.example/${id}`;

async function start(page: Page, kv: Record<string, unknown>) {
  await page.clock.setFixedTime(now);
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate((kv) => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', 'readwrite');
      for (const [key, value] of Object.entries(kv)) tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => (open.result.close(), done());
    };
  }), kv);
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test('many tasks: one subject at a time, and what is far off is folded', async ({ page }) => {
  await start(page, { tasks: [...[0, 1, 3, 5].map((n) => task(`m${n}`, 'Maths', day(n))), ...[2, 16, 18, 20].map((n) => task(`e${n}`, 'English', day(n)))] });
  await page.goto('./#/homework');
  await page.reload();
  const tasks = page.getByTestId('task');
  await expect(tasks.filter({ visible: true })).toHaveCount(5);
  await page.getByText('From Thu 28 Jan: 3 more').click();
  await expect(tasks.filter({ visible: true })).toHaveCount(8);

  const filter = page.getByRole('group', { name: 'Tasks by subject' });
  await filter.getByRole('button', { name: /Maths/ }).click();
  await expect(tasks).toHaveCount(4);
  await expect(page.getByText('3 more')).toHaveCount(0);
  // What there is to know about it opens in place, with everything still on one line before that.
  const first = tasks.first();
  const { height } = (await first.boundingBox())!;
  expect(height).toBeLessThan(75);
  await first.getByRole('button', { name: 'Details: Sheet m0' }).click();
  await expect(first).toContainText('Hand it in as a PDF.');
  // On Home it has its place in the plan for today, and only there.
  await page.goto('./#/home');
  await expect(page.getByTestId('home-calendar').getByTestId('task').filter({ hasText: 'Sheet m0' })).toHaveCount(1);
  await expect(page.locator('.cf-cal-lines', { hasText: 'Sheet m0' })).toHaveCount(0);
  await page.goto('./#/homework');
  await filter.getByRole('button', { name: /Maths/ }).click();
  // Ticked off, one after the other: with the last one the rest is back.
  for (const n of [0, 1, 3, 5]) await page.getByRole('checkbox', { name: new RegExp(`Sheet m${n}`) }).click();
  await expect(page.getByRole('checkbox', { name: /Sheet e2/ })).toBeVisible();
  expect(await sideways(page)).toBe(false);
});

test('a full mailbox does not bury what changed, rooms open by topic, old hand-ins go at once', async ({ page, isMobile }) => {
  const items = Array.from({ length: 30 }, (_, i) => ({ name: `Work_sheet_${i}_final_version_with_all_the_solutions.pdf`, kind: 'file', link: link(`f${i}`), section: `Topic ${1 + Math.floor(i / 10)}` }));
  const mail = (i: number, d: number) => ({ id: `iserv-m${i}`, kind: 'message', title: `Newsletter ${i}`, text: '', day: day(d), from: 'Office', ...(i < 3 ? { unread: true } : {}) });
  await start(page, {
    schoolData: { m: { at, data: { lessons: [], events: [], tasks: [1, 2, 3, 4].map((n) => ({ id: `t${n}`, kind: 'homework', subject: 'Maths', text: `Old ${n}`, due: day(-n), link: link(`t${n}`) })), courses: [{ id: 'c', name: 'Maths 10b', link: link('c'), items }] } } },
    schoolPrivate: { m: { news: [...[0, 1, 2, 3, 4, 5].map((i) => mail(i, 0)), ...[6, 7, 8, 9].map((i) => mail(i, -1)), { id: 'untis-m1', kind: 'message', title: 'Bring your folder', text: 'Please.', day: day(0), from: 'Miller' }], changes: [{ id: 'x', kind: 'cancelled', at: now.toISOString(), subject: 'Maths', text: '', day: day(1), time: '07:30' }] } }
  });
  await page.goto('./#/school');
  await page.reload();
  const lines = page.locator('.cf-feed > li:not(.cf-feed-day)');
  await expect(lines.nth(0)).toContainText('Maths is cancelled');
  await expect(lines.nth(1)).toContainText('Bring your folder');
  await expect(lines.nth(2)).toContainText(/6 mails\s*3 not read/);
  await expect(page.getByText('Newsletter 0')).toBeHidden();
  await page.getByTestId('school-mails').first().locator('summary').first().click();
  await expect(page.getByText('Newsletter 0')).toBeVisible();

  await page.getByText('4 not handed in').click();
  await page.getByRole('button', { name: 'Old 1 is settled' }).click();
  await expect(page.getByText('3 not handed in')).toBeVisible();
  await page.getByRole('button', { name: 'All of them are settled' }).click();
  await expect(page.getByText('not handed in')).toHaveCount(0);

  const room = page.getByTestId('school-room');
  await room.locator('summary').first().click();
  await expect(room.getByRole('link', { name: /Work/ })).toHaveCount(0);
  await room.getByText('Topic 2').click();
  await expect(room.getByRole('link', { name: /Work/ })).toHaveCount(10);
  // A search looks into every topic.
  await page.getByLabel('Search in all rooms').fill('sheet_25');
  await expect(room.getByRole('link', { name: /Work/ })).toHaveCount(1);
  expect(await sideways(page)).toBe(false);
  await page.reload();
  await expect(page.getByText('not handed in')).toHaveCount(0);

  // The search at the top knows the files and the letters, too.
  if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.locator(isMobile ? '#menu-search' : '#header-search').fill('folder');
  const found = page.locator('.kh-results:visible');
  await expect(found.getByRole('button', { name: /Bring your folder/ })).toBeVisible();
  await page.locator(isMobile ? '#menu-search' : '#header-search').fill('sheet_7 maths');
  // A name without spaces breaks instead of running out of the box.
  expect(await found.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.context().route('https://moodle.example/**', (route) => route.fulfill({ body: 'the file' }));
  const [file] = await Promise.all([page.waitForEvent('popup'), found.getByRole('button', { name: /Work_sheet_7/ }).click()]);
  expect(file.url()).toBe('https://moodle.example/f7');
  await file.close();

  // On Home the change comes first, and read mails stay away.
  await page.goto('./#/home');
  const ahead = page.getByRole('region', { name: 'From school' });
  await expect(ahead.locator('.cf-feed > li').first()).toContainText('Maths is cancelled');
  await expect(ahead).toContainText('Bring your folder');
});
