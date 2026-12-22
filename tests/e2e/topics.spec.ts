import { expect, test, type Page } from '@playwright/test';

async function put(page: Page, records: Record<string, unknown>) {
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(
    (records) =>
      new Promise<void>((done) => {
        const open = indexedDB.open('course-app');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          for (const [key, value] of Object.entries(records)) tx.objectStore('kv').put(value, key);
          tx.oncomplete = () => (open.result.close(), done());
        };
      }),
    records
  );
}
const at = '2027-01-01T10:00:00.000Z';
const test1 = { id: 't1', kind: 'test', subject: 'Electronics', text: 'Ohm, Kirchhoff', due: '2027-01-22', createdAt: at, changedAt: at };

test('a test without a course is planned by itself, by how hard its topics are and what is known', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await put(page, {
    tasks: [test1],
    schoolLogins: [{ id: 'm', app: 'moodle', name: 'x', site: 'https://moodle.example', token: 't' }],
    schoolData: { m: { at: new Date(2027, 0, 12, 15).toISOString(), data: { lessons: [], tasks: [], events: [], courses: [{ id: 'c', name: 'Electronics 12', link: 'https://moodle.example/c', items: [{ name: 'Worksheet Kirchhoff', kind: 'file', link: 'https://moodle.example/1', section: 'Basics' }, { name: 'Script', kind: 'file', link: 'https://moodle.example/2', section: 'Capacitors' }, { name: 'Hello', kind: 'page', link: 'https://moodle.example/3', section: 'General' }] }] } } }
  });
  await page.goto('./#/homework');
  await page.reload();
  await page.getByRole('link', { name: 'Plan for Electronics: Ohm, Kirchhoff' }).click();
  const topics = page.getByTestId('topic');
  await expect(topics).toHaveCount(2);
  const steps = page.getByTestId('plan-step');
  await expect(steps.last()).toContainText('Go over everything once');

  // Well known: only repeated from now on. Hard and new: more often.
  const learning = () => steps.filter({ hasText: 'Learn' }).allInnerTexts().then((x) => x.join(' '));
  await topics.filter({ hasText: 'Ohm' }).getByLabel('Well').check();
  await expect.poll(learning).not.toContain('Ohm');
  const before = await steps.filter({ hasText: 'Kirchhoff' }).filter({ hasText: 'Learn' }).count();
  await topics.filter({ hasText: 'Kirchhoff' }).getByLabel('Hard').check();
  await topics.filter({ hasText: 'Kirchhoff' }).getByLabel('Not yet').check();
  await expect.poll(() => steps.filter({ hasText: 'Kirchhoff' }).filter({ hasText: 'Learn' }).count()).toBeGreaterThan(before);

  // The course room suggests its sections, not the ones that say nothing.
  await expect(page.getByRole('button', { name: 'General' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Capacitors' }).click();
  await expect(topics).toHaveCount(3);
  await page.getByLabel('Add a topic').fill('Power');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(topics).toHaveCount(4);

  // Today's session, with its material, is ticked off with how it went.
  await expect(page.getByRole('link', { name: 'Worksheet Kirchhoff' })).toBeVisible();
  await page.getByRole('button', { name: 'Done: Kirchhoff' }).click();
  await page.getByRole('button', { name: 'Badly' }).click();
  await expect(page.getByRole('button', { name: 'Not done after all: Kirchhoff' })).toBeVisible();
  await page.reload();
  await expect(topics).toHaveCount(4);
  await page.getByRole('button', { name: 'Not done after all: Kirchhoff' }).click();
  await expect(page.getByRole('button', { name: 'Done: Kirchhoff' })).toBeVisible();

  // The calendar and Home know about it.
  await page.goto('./#/calendar');
  await expect(page.getByTestId('day-times')).toContainText('Electronics: Ohm, Kirchhoff');
  await page.goto('./#/home');
  await expect(page.getByTestId('test-ahead')).toContainText('% ready');

  // Removing every topic means: don't plan this one. That can be taken back.
  await page.goto('./#/homework/plan/t1');
  for (let n = 4; n > 0; n--) {
    await topics.first().getByRole('button', { name: /^Remove/ }).click();
    await expect(topics).toHaveCount(n - 1);
  }
  await expect(page.getByText('Nothing is planned for this test.')).toBeVisible();
  await page.getByRole('button', { name: 'Plan it' }).click();
  await expect(topics).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('homework is planned by how much work it is, in the holidays as well', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  const hw = (id: string, due: string, more = {}) => ({ id, kind: 'homework', subject: 'Maths', text: id, due, createdAt: at, changedAt: at, ...more });
  await put(page, {
    tasks: [hw('Essay', '2027-01-14')],
    schoolLogins: [{ id: 'u', app: 'link', name: 'x', url: 'https://x.example/a.ics', lessons: false }],
    schoolData: { u: { at: new Date(2027, 0, 12, 15).toISOString(), data: { lessons: [], tasks: [], events: [{ id: 'f', title: 'Winter holidays', day: '2027-01-11', end: '2027-01-15', free: true }] } } }
  });
  await page.goto('./#/calendar/2027-01-13');
  await page.reload();
  await expect(page.getByTestId('day-times')).toContainText('Essay');
  // A lot of work: an evening is kept in hand.
  await page.goto('./#/homework');
  await page.getByRole('button', { name: 'Edit Essay' }).click();
  await page.getByLabel('How much work').selectOption('3');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.goto('./#/calendar/2027-01-12');
  await expect(page.getByTestId('day-times')).toContainText('Essay');
  await page.goto('./#/homework');
  await page.getByRole('button', { name: 'Edit Essay' }).click();
  await expect(page.getByLabel('How much work')).toHaveValue('3');
});
