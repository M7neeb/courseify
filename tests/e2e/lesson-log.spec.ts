import { expect, test, type Page } from '@playwright/test';

const at = '2027-01-01T10:00:00.000Z';
const DAY = '2027-01-12';
const lesson = (day: string, start: string, end: string, subject: string) => ({ day, start, end, subject, room: 'B12' });
const days = [DAY, '2027-01-13', '2027-01-14', '2027-01-15'];
const kv = {
  schoolLogins: [{ id: 'm', app: 'moodle', name: 'x', site: 'https://moodle.example', token: 't' }],
  schoolData: { m: { at, data: {
    lessons: days.flatMap((d) => [lesson(d, '07:30', '09:00', 'Electronics'), lesson(d, '09:20', '10:50', 'English'), lesson(d, '11:10', '12:40', 'Electronics')]), tasks: [], events: [],
    courses: [{ id: 'c', name: 'Electronics 12', link: 'https://moodle.example/c', items: ['Resistance', 'Capacitors', 'Coils', 'Motors'].map((section, i) => ({ name: `Sheet ${i}`, kind: 'file', link: `https://moodle.example/${i}`, section })) }]
  } } },
  subjectNotes: [{ id: 'n1', subject: 'Electronics', text: 'Capacitors', date: '2027-01-11', createdAt: at, changedAt: at }],
  tasks: [{ id: 't1', kind: 'test', subject: 'Electronics', text: 'Test 2', due: '2027-01-22', createdAt: at, changedAt: at }]
};
async function clock(page: Page, day: number, hour: number) {
  await page.clock.setFixedTime(new Date(2027, 0, day, hour));
  await page.goto('./#/home');
  await page.reload();
  await expect(page.getByTestId('school-now')).toBeVisible();
}
async function start(page: Page) {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 8));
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
const log = (page: Page) => page.getByTestId('lesson-log');

test('after school every subject is asked about once; a tap or a line is enough, and the next test knows it', async ({ page }) => {
  await start(page);
  await clock(page, 12, 11);
  await expect(log(page)).toHaveCount(0);
  await clock(page, 12, 13);
  await expect(log(page)).toContainText('Electronics');
  await expect(log(page)).toContainText('1 more after this');
  // What came last and what follows it in the course room.
  await expect(log(page).getByRole('list', { name: 'Suggestions' }).getByRole('button')).toHaveText(['Capacitors', 'Coils']);
  await log(page).getByRole('button', { name: 'Coils' }).click();
  await expect(log(page)).toContainText('English');
  await log(page).getByRole('textbox').fill('Conditional sentences');
  await page.keyboard.press('Enter');
  await expect(log(page)).toHaveCount(0);
  await expect(page.getByText('All noted.')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('school-now')).toBeVisible();
  await expect(log(page)).toHaveCount(0);

  await page.goto('./#/homework/topics/t1');
  await expect(page.getByRole('region', { name: 'Likely' }).getByRole('checkbox')).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Likely' })).toContainText('Coils');
});

test('"Not today" is kept for the day, and a subject passed over three times is left alone', async ({ page }) => {
  await start(page);
  await clock(page, 12, 13);
  await log(page).getByRole('button', { name: 'Not today' }).click();
  await expect(log(page)).toHaveCount(0);
  await clock(page, 12, 14);
  await expect(log(page)).toHaveCount(0);
  await clock(page, 13, 13);
  await log(page).getByRole('button', { name: 'Nothing new' }).click();
  await expect(log(page)).toContainText('English');
  await log(page).getByRole('textbox').fill('Conditional sentences');
  await log(page).getByRole('button', { name: 'Save' }).click();
  await expect(log(page)).toHaveCount(0);
  await clock(page, 14, 13);
  await expect(log(page)).toContainText('Electronics');
  await log(page).getByRole('button', { name: 'Nothing new' }).click();
  await expect(page.getByText('Courseify asks about Electronics again once you note something there.')).toBeVisible();
  await expect(log(page)).toContainText('English');
});

test('it fits the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page);
  await clock(page, 12, 13);
  await expect(log(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
