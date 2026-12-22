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

test('a study session runs with the timer and asks how it went at the end', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 12, 15) });
  await put(page, { tasks: [test1] });
  await page.goto('./#/homework/plan/t1');
  await page.reload();
  const start = page.getByRole('button', { name: /^Start with timer: / }).first();
  const topic = (await start.getAttribute('aria-label'))!.split(': ')[1]!;
  await start.click();
  await expect(page.getByTestId('focus-clock')).toBeVisible();
  await expect(page.locator('.cf-focus-now')).toContainText(`Electronics: ${topic}`);
  // The app may be closed meanwhile.
  await page.reload();
  await expect(page.getByTestId('focus-clock')).toBeVisible();
  await page.clock.fastForward('01:30:00');
  await page.getByRole('button', { name: 'Well', exact: true }).click();
  await expect(page.getByText('Noted. The plan follows.')).toBeVisible();
  await page.goto('./#/homework/plan/t1');
  await expect(page.getByRole('button', { name: `Not done after all: ${topic}` })).toBeVisible();
});

test('what was missed while away is planned with one tap, and offered only once', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 14, 15));
  const lesson = (day: string, subject: string, start: string, end: string) => ({ day, subject, start, end, room: '' });
  const now = new Date(2027, 0, 14, 15).toISOString();
  await put(page, {
    schoolLogins: [{ id: 'u', app: 'link', name: 'x', url: 'https://x.example/a.ics', lessons: true }],
    schoolData: { u: { at: now, data: { lessons: [lesson('2027-01-12', 'Maths', '07:30', '09:00'), lesson('2027-01-12', 'Physics', '09:20', '10:50'), lesson('2027-01-19', 'Maths', '07:30', '09:00')], tasks: [], events: [] } } },
    schoolPrivate: { u: { news: [], parts: [], absences: [{ id: 'a', day: '2027-01-12', start: '07:30', endTime: '14:30', reason: 'Ill', excused: true }] } }
  });
  await page.goto('./#/calendar');
  await page.goto('./#/home');
  await page.reload();
  const card = page.getByTestId('catch-up');
  await expect(card.getByRole('listitem')).toHaveCount(2);
  await card.getByRole('button', { name: 'Not needed: Physics' }).click();
  await card.getByRole('button', { name: 'Plan it: Maths' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('home-calendar')).toBeVisible();
  await expect(card).toHaveCount(0);
  // Due with the next lesson, planned before it.
  await page.goto('./#/homework');
  await expect(page.getByRole('heading', { name: 'Tue 19 Jan' })).toBeVisible();
  await expect(page.getByTestId('task')).toContainText('Catch up on Tue 12 Jan');
});
