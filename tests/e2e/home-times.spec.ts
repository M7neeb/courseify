import { expect, test, type Page } from '@playwright/test';

// Home at different times of the same school day.

const at = '2027-01-01T10:00:00.000Z';
const lesson = (day: string, start: string, end: string, subject: string, more = {}) => ({ day, start, end, subject, room: 'B12', teacher: 'Miller', ...more });
const kv = {
  schoolData: { u: { at, data: {
    lessons: [
      lesson('2027-01-13', '07:30', '09:00', 'Maths'), lesson('2027-01-13', '09:20', '10:50', 'English'),
      lesson('2027-01-14', '07:30', '09:00', 'Physics'), lesson('2027-01-14', '09:20', '10:50', 'History'),
      lesson('2027-01-18', '07:30', '09:00', 'Maths', { state: 'cancelled' }), lesson('2027-01-18', '09:20', '10:50', 'English')
    ],
    tasks: [], events: [{ id: 'trip', title: 'Class trip to Hamburg', day: '2027-01-15', end: '2027-01-17' }]
  } } },
  tasks: [
    { id: 'm', kind: 'homework', subject: 'Maths', text: 'Page 43', due: '2027-01-13', createdAt: at, changedAt: at },
    { id: 'o', kind: 'homework', subject: 'English', text: 'Online essay', due: '2027-01-13', from: 'moodle', createdAt: at, changedAt: at }
  ]
};

async function open(page: Page, hour: number, minute = 0) {
  await page.clock.setFixedTime(new Date(2027, 0, 13, hour, minute));
  await page.goto('./#/home');
  await page.reload();
  await expect(page.getByTestId('school-now')).toBeVisible();
}

test('homework for a lesson today is asked for before it, not planned for the evening after', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 13, 6, 50));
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

  await open(page, 6, 50);
  const before = page.getByTestId('before-lesson');
  const home = page.getByTestId('home-calendar');
  await expect(before.getByTestId('task')).toHaveText(/Page 43\s*Maths, until 07:30/);
  await expect(home.getByTestId('day-times').getByTestId('task')).toHaveText(/Online essay/);
  await expect(home.getByTestId('task')).toHaveCount(2);
  // Something that lasts longer is one bar in the week, and a change shows on its day.
  await expect(home.locator('.cf-bar')).toHaveCount(1);
  await expect(home.locator('.cf-bar')).toHaveText('Class trip to Hamburg');
  await expect(home.locator('.cf-cal-strip button').nth(5)).toContainText('from 09:20');
  // Five days ahead is not yet a line of its own.
  await expect(page.getByTestId('school-changes')).toHaveCount(0);

  // The lesson has begun: too late for it, so it is planned like anything else.
  await open(page, 8);
  await expect(before).toHaveCount(0);
  await expect(home.getByTestId('day-times')).toContainText('Page 43');

  // In the evening: what to pack for tomorrow.
  await open(page, 19);
  await expect(page.getByTestId('next-subjects')).toHaveText('Subjects: Physics, History');
  await open(page, 6, 50);
  await before.getByRole('checkbox').click();
  await expect(before).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
