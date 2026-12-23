import { test, expect, type Page } from '@playwright/test';

const question = (id: string) => ({ id, kind: 'multiple-choice', prompt: `Question ${id}`, options: ['Right', 'Wrong'], answer: 0, hint: 'h', explanation: 'e' });
const lesson = (id: string) => ({ id, title: `Lesson ${id}`, blocks: [{ id: `${id}-t`, type: 'text', markdown: 'Read this.' }, { id: `${id}-q`, type: 'quiz', questions: [1, 2, 3, 4].map((n) => question(`${id}-${n}`)) }] });
const course = {
  schemaVersion: 2, kind: 'course', id: 'physics-10', title: 'Physics 10', description: 'd', subject: 'Physics', language: 'en', version: '1.0',
  modules: ['a', 'b', 'c'].map((m) => ({ id: m, title: `Unit ${m.toUpperCase()}`, lessons: [1, 2].map((n) => lesson(`${m}${n}`)) }))
};

const day = (page: Page) => page.getByTestId('calendar-day');
const cell = (page: Page, date: string) => page.locator(`.cf-calendar [data-day='${date}']`);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test.beforeEach(async ({ page }) => {
  // A Tuesday.
  await page.clock.setFixedTime(new Date(2026, 11, 22, 15));
});

async function addDate(page: Page, title: string, fill: () => Promise<void> = async () => {}) {
  await page.getByRole('button', { name: 'Add a date' }).click();
  await page.getByLabel('What is it?').fill(title);
  await fill();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
}

test('dates are put in, repeat, are left out once, and are there after reopening', async ({ page }) => {
  await page.goto('./#/calendar');
  await expect(day(page).getByRole('heading', { level: 2 })).toHaveText('Tuesday 22 December');
  await addDate(page, 'Football training', async () => {
    await page.getByLabel('Starts at').fill('16:00');
    await page.getByLabel('Ends at').fill('15:00');
    await expect(page.getByRole('alert')).toContainText('has to end after it starts');
    await page.getByLabel('Ends at').fill('17:30');
    await page.getByText('Several days, repeat, note').click();
    await page.getByLabel('Repeats').selectOption('Every week');
  });
  await expect(day(page).getByTestId('day-times')).toContainText(/16:00to17:30\s*Football training/);
  await page.reload();
  await cell(page, '2026-12-29').click();
  await expect(day(page)).toContainText('Football training');
  await page.getByRole('button', { name: 'Edit Football training' }).click();
  await page.getByRole('button', { name: 'Delete only this one' }).click();
  await expect(day(page)).toContainText('Nothing planned.');
  await expect(cell(page, '2026-12-22')).toHaveAccessibleName(/Football training/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(day(page)).toContainText('Football training');
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: 'January 2027' })).toBeVisible();
  await expect(cell(page, '2027-01-05')).toHaveAccessibleName(/Football training/);
  await cell(page, '2027-01-05').click();
  await page.getByRole('button', { name: 'Edit Football training' }).click();
  await page.getByRole('button', { name: 'Delete all of them' }).click();
  await expect(cell(page, '2027-01-12')).not.toHaveAccessibleName(/Football training/);
  await page.reload();
  // The same day is open again.
  await expect(day(page).getByRole('heading', { level: 2 })).toHaveText('Tuesday 5 January');
  await expect(day(page)).toContainText('Nothing planned.');
});

test('a test with a course fills the days before it, and days off and study time move the lessons', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Physics 10”.')).toBeVisible();

  await page.goto('./#/calendar/2026-12-30');
  await expect(page.getByText('No tests yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Add homework or a test' }).click();
  await page.getByRole('radio', { name: 'Test' }).check();
  await expect(page.getByLabel('On', { exact: true })).toHaveValue('2026-12-30');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Physics');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  // Without a course it is planned by its topics; a course takes over once it is picked.
  await expect(page.getByRole('region', { name: 'Your tests' })).toContainText(/ready, about/);
  await day(page).getByRole('button', { name: 'Edit Physics' }).click();
  await page.getByLabel('Learn for it from a course').selectOption('Physics 10');
  await page.getByRole('checkbox', { name: 'All units' }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(day(page).getByTestId('calendar-test')).toContainText('Physics');
  await expect(page.getByRole('region', { name: 'Your tests' })).toContainText(/about \d+\smin a day on 8 days/);

  await page.getByRole('button', { name: 'Today', exact: true }).click();
  const study = day(page);
  await expect(study.getByRole('link', { name: 'Lesson a1' })).toHaveAttribute('href', '#/course/physics-10/a1');
  await expect(cell(page, '2026-12-23')).toHaveAccessibleName(/Study for \d+\smin/);

  // Christmas is free: nothing on those days, and nothing is lost.
  await cell(page, '2026-12-24').click();
  await addDate(page, 'Christmas', async () => {
    await page.getByText('Several days, repeat, note').click();
    await page.getByLabel('Last day').fill('2026-12-26');
    await page.getByLabel('No studying on this day').check();
  });
  for (const free of ['2026-12-24', '2026-12-25', '2026-12-26']) await expect(cell(page, free)).not.toHaveAccessibleName(/Study for/);
  const lessons = new Set<string>();
  for (const date of ['2026-12-22', '2026-12-23', '2026-12-27', '2026-12-28', '2026-12-29']) {
    await cell(page, date).click();
    for (const text of await study.getByTestId('plan-step').filter({ hasText: 'New lesson' }).allTextContents()) lessons.add(text.match(/Lesson \w\d/)![0]);
  }
  expect([...lessons].sort()).toEqual(['Lesson a1', 'Lesson a2', 'Lesson b1', 'Lesson b2', 'Lesson c1', 'Lesson c2']);

  // No time on Wednesdays any more.
  await page.getByText('How long do you want to study?').click();
  await page.getByRole('combobox', { name: 'Wednesday' }).selectOption('Nothing');
  await expect(cell(page, '2026-12-23')).not.toHaveAccessibleName(/Study for/);
  await page.reload();
  await expect(cell(page, '2026-12-23')).not.toHaveAccessibleName(/Study for/);

  // The plan of the test agrees with the calendar.
  await page.getByRole('link', { name: 'Plan for Physics' }).click();
  await expect(page.getByRole('heading', { name: 'Tomorrow' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Fri 25 Dec' })).toHaveCount(0);

  await page.goto('./#/home');
  const home = page.getByTestId('home-calendar');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/Tuesday\s+22\s+December/);
  await expect(home.getByTestId('plan-step').first()).toBeVisible();
  await home.getByRole('button', { name: /Thursday 24 December/ }).click();
  await expect(home).toContainText('Christmas');
  await home.getByRole('link', { name: 'Calendar' }).click();
  await expect(day(page).getByRole('heading', { level: 2 })).toHaveText('Thursday 24 December');
});

test('week view, arrow keys and a 320 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/calendar');
  await addDate(page, 'Dentist with a rather long name that does not fit on one line');
  expect(await sideways(page)).toBe(false);
  await cell(page, '2026-12-22').focus();
  await page.keyboard.press('ArrowDown');
  await expect(cell(page, '2026-12-29')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('heading', { name: 'January 2027' })).toBeVisible();
  await expect(cell(page, '2027-01-05')).toBeFocused();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  const week = page.getByTestId('week-grid');
  // A weekend with nothing on it is left out.
  await expect(week.locator('section')).toHaveCount(5);
  await expect(week).toContainText('Dentist');
  expect(await sideways(page)).toBe(false);
  // The view is remembered.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Week', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Next week' }).click();
  await expect(day(page).getByRole('heading', { level: 2 })).toHaveText('Tuesday 29 December');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: "Put everything into my phone's calendar" }).click()]);
  expect(file.suggestedFilename()).toBe('courseify-calendar.ics');
});

test('a month says in words what a day holds, also on a phone, and other themes keep it readable', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const at = '2026-12-01T10:00:00.000Z';
      const task = (id: string, kind: string, subject: string, text: string) => ({ id, kind, subject, text, due: '2026-12-28', createdAt: at, changedAt: at });
      const tx = open.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put([task('a', 'test', 'Maths', 'Functions'), task('b', 'homework', 'English', 'Read'), task('c', 'homework', 'History', 'Map'), task('d', 'homework', 'Art', 'Paint')], 'tasks');
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.goto('./#/calendar');
  await page.reload();
  const chips = cell(page, '2026-12-28').locator('.cf-daychip:visible');
  await expect(chips).toHaveCount(2);
  await expect(chips.first()).toContainText('Maths');
  await expect(cell(page, '2026-12-28')).toContainText('+2');
  // One line each: a label that takes two is a rule from somewhere else.
  for (const box of await chips.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(box).toBeLessThan(26);
  // The way back to today only shows when there is one.
  await expect(page.getByRole('button', { name: 'Today', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'January 2027' })).toBeVisible();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'December 2026' })).toBeVisible();
});

test('the list goes through the coming weeks and opens a day in its place', async ({ page }) => {
  await page.goto('./#/calendar');
  await addDate(page, 'Trip', async () => {
    await page.getByLabel('Day', { exact: true }).fill('2026-12-28');
    await page.getByText('Several days, repeat, note').click();
    await page.getByLabel('Last day').fill('2027-01-02');
  });
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const list = page.getByTestId('day-list');
  await expect(list.getByTestId('list-day').filter({ hasText: 'Trip' })).toHaveCount(1);
  // It is open, because it was picked. A second tap closes it.
  await expect(day(page).getByRole('heading', { level: 2 })).toHaveText('Monday 28 December');
  await cell(page, '2026-12-28').click();
  await expect(day(page)).toHaveCount(0);
  await expect(list).toContainText(/until Sat 2 Jan\s*Trip/);
  await cell(page, '2026-12-22').click();
  await addDate(page, 'Dentist');
  await expect(day(page)).toContainText('Dentist');
  expect(await sideways(page)).toBe(false);
  await page.reload();
  await expect(page.getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(list).toContainText('Dentist');
  await page.getByRole('button', { name: 'Next month' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'January 2027' })).toBeVisible();
  await expect(list).toContainText('Trip');
});

test('what lasts longer runs through the month as one bar, and parts can be hidden for good', async ({ page }) => {
  await page.goto('./#/calendar');
  await addDate(page, 'Trip', async () => {
    await page.getByLabel('Day', { exact: true }).fill('2026-12-26');
    await page.getByText('Several days, repeat, note').click();
    await page.getByLabel('Last day').fill('2026-12-29');
  });
  await addDate(page, 'Dentist', async () => { await page.getByLabel('Day', { exact: true }).fill('2026-12-30'); });
  // Over a weekend: one piece in each row, as wide as its days.
  const bars = page.locator('.cf-bar');
  await expect(bars).toHaveCount(2);
  const [first, second] = await bars.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width * 7)));
  expect([first, second]).toEqual([2, 2]);
  await expect(cell(page, '2026-12-28')).toHaveAccessibleName(/Trip/);
  await expect(cell(page, '2026-12-28').locator('.cf-daychip')).toHaveCount(0);
  await expect(cell(page, '2026-12-30').locator('.cf-daychip')).toHaveCount(1);

  const dates = page.getByRole('group', { name: 'What the calendar shows' }).getByRole('button', { name: 'Dates' });
  await dates.click();
  await expect(bars).toHaveCount(0);
  await expect(cell(page, '2026-12-30').locator('.cf-daychip')).toHaveCount(0);
  await page.reload();
  await expect(dates).toHaveAttribute('aria-pressed', 'false');
  await expect(bars).toHaveCount(0);
  // The day itself keeps nothing back.
  await cell(page, '2026-12-30').click();
  await expect(day(page)).toContainText('Dentist');
  await dates.click();
  await expect(bars).toHaveCount(2);
});

test('a swipe turns the page, scrolling does not', async ({ page }) => {
  await page.goto('./#/calendar');
  const swipe = (from: [number, number], to: [number, number]) =>
    page.locator('.cf-cal-sheet').evaluate((el, [a, b]) => {
      const touch = ([x, y]: number[]) => new Touch({ identifier: 1, target: el, clientX: x!, clientY: y! });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(a!)], changedTouches: [touch(a!)], bubbles: true }));
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(b!)], bubbles: true }));
    }, [from, to]);
  await expect(page.getByRole('heading', { level: 1, name: 'December 2026' })).toBeVisible();
  await swipe([300, 300], [100, 320]);
  await expect(page.getByRole('heading', { level: 1, name: 'January 2027' })).toBeVisible();
  await swipe([100, 300], [180, 500]);
  await expect(page.getByRole('heading', { level: 1, name: 'January 2027' })).toBeVisible();
  await swipe([100, 300], [300, 310]);
  await expect(page.getByRole('heading', { level: 1, name: 'December 2026' })).toBeVisible();
});

test('in the week a click on a free hour starts an entry there; a finger only picks the day', async ({ page, isMobile }) => {
  await page.goto('./#/calendar');
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  const lane = page.getByRole('region', { name: 'Wednesday 23 December' }).getByRole('list').last();
  const { width, height } = (await lane.boundingBox())!;
  // The hours shown are 8 to 14 on an empty week.
  await lane.click({ position: { x: width / 2, y: (height * 2.6) / 6 } });
  await expect(day(page).getByRole('heading', { level: 2 })).toHaveText('Wednesday 23 December');
  if (isMobile) return expect(day(page).getByLabel('What is it?')).toHaveCount(0);
  await expect(page.getByLabel('Starts at')).toHaveValue('10:30');
  await page.getByLabel('What is it?').fill('Dentist');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByTestId('week-grid').getByRole('button', { name: /10:30.*Dentist/ }).click();
  await expect(page.getByLabel('What is it?')).toHaveValue('Dentist');
});
