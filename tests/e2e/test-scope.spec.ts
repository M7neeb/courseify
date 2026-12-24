import { expect, test, type Page } from '@playwright/test';

const at = '2027-01-01T10:00:00.000Z';
const file = (name: string, section: string) => ({ name, kind: 'file', link: `https://moodle.example/${encodeURIComponent(name)}`, section });
const task = (id: string, kind: string, text: string, due: string, more = {}) => ({ id, kind, subject: 'Electronics', text, due, createdAt: at, changedAt: at, ...more });
const page1 = { id: 'p1', subject: 'Electronics', title: 'Capacitors', blocks: [{ id: 'b1', kind: 'p', text: 'A capacitor stores charge. '.repeat(30), at: 1 }], createdAt: at, changedAt: '2027-01-08T10:00:00.000Z' };

async function start(page: Page, more: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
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
    {
      tasks: [task('t1', 'test', 'Test 2', '2027-01-22'), task('t0', 'test', 'Resistance', '2026-11-20', { done: at }), task('h1', 'homework', 'Worksheet capacitor', '2027-01-08', { done: at })],
      subjectNotes: [{ id: 'n1', subject: 'Electronics', text: "Topics: Kirchhoff's laws, power", date: '2027-01-11', test: 't1', createdAt: at, changedAt: at }],
      pages: [page1],
      schoolLogins: [{ id: 'm', app: 'moodle', name: 'x', site: 'https://moodle.example', token: 't' }],
      schoolData: { m: { at: new Date(2027, 0, 12, 15).toISOString(), data: { lessons: [], tasks: [], events: [], courses: [{ id: 'c', name: 'Electronics 12', link: 'https://moodle.example/c', items: [file('Hello', 'General'), file('Intro', 'Resistance'), file('Sheet 4.pdf', 'Capacitors'), file('Sheet 9.pdf', 'Transistors')] }] } } },
      ...more
    }
  );
  await page.reload();
}
const row = (page: Page, name: string) => page.getByTestId('scope-topic').filter({ has: page.getByRole('checkbox', { name }) });

test('Home and the plan say what was found; ticked topics become the plan, the others do not come back', async ({ page }) => {
  await start(page);
  await expect(page.getByTestId('test-ahead')).toContainText('4 topics found');
  await page.getByTestId('test-ahead').click();
  await expect(page.getByTestId('scope-card')).toContainText('2 of them were announced');
  await page.getByRole('link', { name: 'See the topics' }).click();

  await expect(page.getByRole('region', { name: 'Announced' }).getByRole('checkbox')).toHaveCount(2);
  await expect(row(page, 'Capacitors').getByRole('checkbox')).toBeChecked();
  await expect(row(page, 'Resistance').getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByRole('region', { name: 'Was in the last test' })).toContainText('Resistance');
  // Every topic says why.
  await row(page, 'Capacitors').locator('summary').click();
  await expect(row(page, 'Capacitors').getByRole('link', { name: 'Sheet 4.pdf' })).toHaveAttribute('href', 'https://moodle.example/Sheet%204.pdf');
  await expect(row(page, 'Capacitors')).toContainText('Worksheet capacitor');

  await row(page, 'Transistors').getByRole('checkbox').uncheck();
  // A pasted list ticks what is there and adds the rest.
  await page.getByLabel(/^Something missing/).fill('- Resistance\n- Transformers');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(row(page, 'Resistance').getByRole('checkbox')).toBeChecked();
  await expect(page.getByRole('region', { name: 'Your list' })).toContainText('Transformers');
  await page.getByRole('button', { name: 'Learn these 5 topics' }).click();

  await expect(page).toHaveURL(/#\/homework\/plan\/t1$/);
  await expect(page.getByTestId('topic')).toHaveCount(5);
  await expect(page.getByTestId('scope-card')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Transistors' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('topic')).toHaveCount(5);
  // Coming back shows what was picked, not the first guess.
  await page.getByRole('link', { name: 'What could come up?' }).click();
  await expect(row(page, 'Transistors').getByRole('checkbox')).not.toBeChecked();
  await expect(row(page, 'Transformers').getByRole('checkbox')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Learn these 5 topics' })).toBeVisible();
});

test('a course is started with the topics, what was done in class and the notebook', async ({ page }) => {
  await start(page);
  await page.goto('./#/homework/topics/t1');
  await page.getByRole('button', { name: 'Make a course from it' }).click();
  await expect(page).toHaveURL(/#\/prompt/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('course-app:create'))).not.toBeNull();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('course-app:create')!));
  expect(kept.topic).toContain("Electronics: Kirchhoff's laws, Power, Capacitors");
  expect(kept.context).toContain('Worksheet capacitor');
  expect(kept.context).toContain('Sheet 4.pdf');
  expect(kept.sourceMode).toBe('pasted');
  expect(kept.material).toContain('A capacitor stores charge.');
  // The topics are in the plan as well.
  await page.goto('./#/homework/plan/t1');
  await expect(page.getByTestId('topic').first()).toContainText("Kirchhoff's laws");
});

test('with nothing to go by the page says what helps, and a list can still be typed', async ({ page }) => {
  await start(page, { tasks: [task('t1', 'test', 'Test 2', '2027-01-22')], subjectNotes: [], pages: [], schoolLogins: [], schoolData: {} });
  await page.goto('./#/homework/topics/t1');
  await expect(page.getByText('There is nothing to find yet.')).toBeVisible();
  await page.getByLabel(/^Something missing/).fill('Ohm');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Learn this topic' }).click();
  await expect(page.getByTestId('topic')).toHaveCount(1);
  await expect(page.getByTestId('topic')).toContainText('Ohm');
  await page.goto('./#/homework/topics/nope');
  await expect(page.getByTestId('scope-topic')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Test not found');
});

test('it fits the smallest phone with long names', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page, { subjectNotes: [{ id: 'n1', subject: 'Electronics', text: 'Topics: Donaudampfschifffahrtselektrizitätenhauptbetriebswerk, power', date: '2027-01-11', test: 't1', createdAt: at, changedAt: at }] });
  await page.goto('./#/homework/topics/t1');
  await expect(page.getByTestId('scope-topic').first()).toBeVisible();
  for (const s of await page.locator('.cf-finds summary').all()) await s.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto('./#/homework/plan/t1');
  await expect(page.getByTestId('scope-card')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
