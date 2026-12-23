import { expect, test, type Page } from '@playwright/test';

const at = '2027-01-01T10:00:00.000Z';
const homework = (id: string, text: string, subject: string, hard: number, due = '2027-01-13') => ({ id, kind: 'homework', subject, text, due, hard, createdAt: at, changedAt: at });
const topicTest = { id: 't1', kind: 'test', subject: 'Electronics', text: 'Circuits', due: '2027-01-18', createdAt: at, changedAt: at, topics: [{ id: 'a', name: 'Coulomb force', hard: 3, known: 0 }] };
const card = (n: number) => ({ id: `c${n}`, front: `Front ${n}`, back: `Back ${n}`, deck: 'Words', createdAt: at, changedAt: at });

async function start(page: Page, records: Record<string, unknown>, time = new Date(2027, 0, 12, 16)) {
  await page.clock.install({ time });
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
  await page.reload();
}
const heading = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 });
const minutes = (n: number) => n * 60_000;

test('an evening from start to finish: the hardest first, a break in between, everything ticked where it belongs', async ({ page }) => {
  await start(page, { tasks: [homework('h1', 'Page 43', 'Maths', 3), homework('h2', 'Read chapter 2', 'English', 1), topicTest] });
  await page.getByRole('link', { name: /^Study now/ }).click();
  await expect(page.getByTestId('session-item')).toHaveCount(3);
  await expect(page.getByTestId('session-end')).toContainText('you are done at');
  await page.getByRole('button', { name: 'Start', exact: true }).click();

  await expect(heading(page)).toHaveText('Page 43');
  await expect(page.getByRole('timer')).toBeVisible();
  // It is still there after closing the app, and from every other page.
  await page.reload();
  await expect(heading(page)).toHaveText('Page 43');
  await expect(page.getByRole('timer')).toBeVisible();
  await page.goto('./#/calendar');
  await expect(page.getByTestId('session-bar')).toContainText('Page 43');
  await page.getByTestId('session-bar').click();
  await page.clock.fastForward(minutes(12));
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  // Hard homework is long enough for a break.
  await expect(heading(page)).toHaveText('Time for a break');
  await page.getByRole('button', { name: /minutes break$/ }).click();
  await expect(heading(page)).toHaveText('Break');
  await page.getByRole('button', { name: 'Go on' }).click();
  await expect(heading(page)).toHaveText('Read chapter 2');
  await page.getByRole('button', { name: 'Done', exact: true }).click();

  await expect(heading(page)).toHaveText('Coulomb force');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Well', exact: true }).click();
  await expect(heading(page)).toHaveText('That was everything for today');
  await expect(page.getByRole('main')).toContainText('3 done, 12 minutes studied today.');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('link', { name: /^(Study now|Go on studying)/ })).toHaveCount(0);
  await expect(page.getByTestId('session-bar')).toHaveCount(0);
  // The homework is ticked and the plan knows about the topic.
  await page.goto('./#/homework/plan/t1');
  await expect(page.getByTestId('plan-step').first()).toContainText('done');
});

test('things can be left out, put off and dropped, and ticking one off elsewhere counts', async ({ page }) => {
  await start(page, { tasks: [homework('h1', 'One', 'Maths', 1), homework('h2', 'Two', 'English', 1), homework('h3', 'Three', 'History', 1), homework('h4', 'Four', 'Physics', 1)] });
  await page.goto('./#/session');
  await page.getByRole('checkbox', { name: /Four/ }).uncheck();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('session-count')).toContainText('1 of 3');
  await expect(heading(page)).toHaveText('One');
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(heading(page)).toHaveText('Two');
  await page.getByRole('button', { name: 'Not today' }).click();
  await expect(heading(page)).toHaveText('Three');
  await page.goto('./#/homework');
  // Ticked, it moves into the folded list of done things, where check() would look for it in vain.
  await page.getByRole('checkbox', { name: /Three/ }).click();
  await expect(page.getByRole('checkbox', { name: /Three/ })).toHaveCount(0);
  await page.getByTestId('session-bar').click();
  await expect(heading(page)).toHaveText('One');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(heading(page)).toHaveText('That was everything for today');
  await expect(page.getByRole('main')).toContainText('Left out: Two.');
});

test('cards come first and move the session on by themselves; the next day starts fresh', async ({ page }) => {
  await start(page, { tasks: [homework('h1', 'One', 'Maths', 2)], ownCards: [card(1)] });
  await page.goto('./#/session');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(heading(page)).toHaveText('Your cards (1)');
  await page.getByRole('link', { name: 'Study the cards' }).click();
  await page.getByRole('button', { name: /Show/ }).click();
  await page.getByRole('button', { name: /^Got it/ }).click();
  await page.getByTestId('session-bar').click();
  await expect(heading(page)).toHaveText('One');
  await page.clock.setFixedTime(new Date(2027, 0, 13, 7));
  await page.reload();
  await expect(heading(page)).toHaveText('Study session');
  await expect(page.getByTestId('session-bar')).toHaveCount(0);
});

test('with nothing planned it says so, and it fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page, {});
  await page.goto('./#/session');
  await expect(page.getByText('Nothing is planned for today.')).toBeVisible();
  await start(page, { tasks: [homework('h1', 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen', 'Donaudampfschifffahrtskunde', 2), topicTest] });
  await page.goto('./#/session');
  const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await fits();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await fits();
  await page.goto('./#/calendar');
  await expect(page.getByTestId('session-bar')).toBeVisible();
  await fits();
});

test('less time today moves the studying to later days, for this one day', async ({ page }) => {
  await start(page, { tasks: [{ ...homework('t1', 'Functions', 'Maths', 1, '2027-01-19'), kind: 'test', topics: [{ id: 'a', name: 'Zeros', hard: 3, known: 0 }, { id: 'b', name: 'Slope', hard: 3, known: 0 }] }] });
  await page.goto('./#/home');
  await expect(page.getByRole('link', { name: /^Study now/ })).toBeVisible();
  await page.getByRole('button', { name: 'Less time today?' }).click();
  await page.getByRole('group', { name: 'Time for studying today' }).getByRole('button', { name: 'Not at all' }).click();
  await expect(page.getByText('No studying today.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Study now/ })).toHaveCount(0);
  // Still so after a restart, and the plan has not lost anything.
  await page.reload();
  await expect(page.getByText('No studying today.')).toBeVisible();
  await page.goto('./#/homework/plan/t1');
  await expect(page.getByRole('main')).toContainText('Zeros');
  await page.goto('./#/home');
  await page.getByRole('button', { name: 'As usual' }).click();
  await expect(page.getByRole('link', { name: /^Study now/ })).toBeVisible();
  // Tomorrow is an ordinary day again.
  await page.getByRole('button', { name: 'Less time today?' }).click();
  await page.getByRole('button', { name: 'Not at all' }).click();
  await expect(page.getByText('No studying today.')).toBeVisible();
  await page.clock.setFixedTime(new Date(2027, 0, 13, 15));
  await page.reload();
  await expect(page.getByRole('link', { name: /^Study now/ })).toBeVisible();
});

test('what a test tomorrow needs stays, and the page says so', async ({ page }) => {
  await start(page, { tasks: [{ ...homework('t1', 'Functions', 'Maths', 1), kind: 'test', topics: [{ id: 'a', name: 'Zeros', hard: 3, known: 0 }] }] });
  await page.goto('./#/home');
  await page.getByRole('button', { name: 'Less time today?' }).click();
  await page.getByRole('button', { name: 'Not at all' }).click();
  await expect(page.getByText(/are left for today: the test is too close/)).toBeVisible();
  await expect(page.getByRole('link', { name: /^Study now/ })).toBeVisible();
});
