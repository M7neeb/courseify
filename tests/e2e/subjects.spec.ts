import { test, expect, type Page } from '@playwright/test';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

async function addTest(page: Page, subject: string, topic: string, due: string) {
  await page.goto(`./#/calendar/${due}`);
  await page.getByRole('button', { name: 'Add homework or a test' }).click();
  await page.getByRole('radio', { name: 'Test' }).check();
  await page.getByLabel('What is it about?', { exact: false }).fill(topic);
  await page.getByRole('combobox', { name: 'Subject' }).fill(subject);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('calendar-test')).toContainText(topic);
}

test('a test that is back becomes a mark, moves the average, and the subject shows the way there', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date(2026, 10, 2, 15));
  await page.goto('./#/grades');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Mathe');
  await page.getByRole('textbox', { name: 'Mark', exact: true }).fill('3');
  await page.getByRole('button', { name: 'Add mark' }).click();
  await expect(page.getByTestId('grade-subject')).toContainText('Average 3');
  await addTest(page, 'M', 'Functions', '2026-12-15');

  // A week after the test it is asked for on Home. It is not late homework.
  await page.clock.setFixedTime(new Date(2026, 11, 22, 15));
  await page.goto('./#/home');
  await page.reload();
  const back = page.getByTestId('awaiting');
  await expect(back).toContainText('M: Functions');
  await expect(page.getByRole('region', { name: 'Coming up' })).toHaveCount(0);
  await back.getByRole('textbox', { name: 'Mark for M: Functions' }).fill('7');
  await back.getByRole('button', { name: 'Save' }).click();
  await expect(back.getByRole('alert')).toContainText('Marks go from 1 to 6');
  await back.getByRole('textbox', { name: 'Mark for M: Functions' }).fill('2+');
  await back.getByRole('button', { name: 'Save' }).click();
  await expect(back).toHaveCount(0);

  await page.goto('./#/subjects');
  await expect(page.getByTestId('subject')).toHaveCount(1);
  await page.getByTestId('subject').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mathe');
  const marks = page.getByTestId('subject-marks');
  await expect(marks).toContainText('Average 2.35');
  await expect(marks).toContainText('Average 3 to 2.35');
  await expect(marks).toContainText('On the report 2');
  await expect(marks.getByRole('img', { name: /from 3 to 2.35/ })).toBeVisible();
  expect(await sideways(page)).toBe(false);

  // Oral marks can count for a share of their own, and that is remembered.
  await page.getByRole('button', { name: 'New mark' }).click();
  const form = page.locator('form').filter({ hasText: 'Oral mark' });
  await expect(form.getByRole('combobox', { name: 'Subject' })).toHaveValue('Mathe');
  await form.getByRole('textbox', { name: 'Mark', exact: true }).fill('1');
  await form.getByLabel('Oral mark').check();
  await form.getByRole('button', { name: 'Add mark' }).click();
  await expect(marks).toContainText('Average 1.9');
  await marks.getByLabel('How written and oral count').selectOption('50');
  await expect(marks).toContainText('Average 1.68');
  await page.reload();
  await expect(marks).toContainText('Average 1.68');
  await page.goto('./#/grades');
  await expect(page.getByTestId('grade-subject')).toContainText('Average 1.68');
});

test('a note that speaks of a test shows on the subject, in the plan and on the day of the test', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 15));
  await addTest(page, 'ET', 'Circuits', '2027-01-10');
  await page.goto('./#/notes');
  await page.getByLabel('New note').click();
  await page.getByRole('combobox', { name: 'Subject' }).fill('ET');
  await page.getByLabel('New note').fill('Teacher said series circuits are on the test on 10.01.');
  await expect(page.getByLabel(/About the test ET: Circuits on/)).toBeChecked();
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByTestId('subject-note')).toContainText('For ET: Circuits');

  await page.goto('./#/subjects/et');
  await expect(page.getByTestId('subject-note')).toContainText('series circuits');
  await page.reload();
  await expect(page.getByTestId('subject-note')).toContainText('series circuits');
  await page.goto('./#/calendar/2027-01-10');
  await expect(page.getByTestId('calendar-day').getByTestId('note-lines')).toContainText('series circuits');
  await page.goto('./#/calendar/2027-01-11');
  await expect(page.getByTestId('note-lines')).toHaveCount(0);

  // Changed so that it is not about the test any more, then deleted and brought back.
  await page.goto('./#/subjects/et');
  await page.getByRole('button', { name: /^Edit Teacher said/ }).click();
  await page.getByLabel(/About the test/).uncheck();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('subject-note')).not.toContainText('For ET');
  await page.getByRole('button', { name: /^Delete Teacher said/ }).click();
  await expect(page.getByTestId('subject-note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('subject-note')).toHaveCount(1);
});

test('the timer counts for a subject, and the search finds what belongs to it', async ({ page, isMobile }) => {
  await page.clock.install({ time: new Date(2026, 10, 2, 15) });
  await addTest(page, 'M', 'Functions', '2026-12-15');
  await page.goto('./#/subjects/mathematik');
  await expect(page.getByText('Nothing in the last 7 days yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Study for 25 minutes' }).click();
  await expect(page.getByText('Time left for M')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Time left for M')).toBeVisible();
  await page.clock.fastForward(26 * 60_000);
  await expect(page.getByText('25 minutes saved.')).toBeVisible();
  const list = page.getByRole('region', { name: 'By subject, last 7 days' });
  await expect(list).toContainText('25 min');
  expect(await sideways(page)).toBe(false);

  // A second run without a subject counts for the day only.
  await page.getByLabel('What for?').selectOption({ label: 'No subject' });
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await page.clock.fastForward(16 * 60_000);
  await expect(page.getByTestId('focus-today')).toHaveText('40 min');
  await expect(list).toContainText('25 min');
  await list.getByRole('link', { name: 'M' }).click();
  await expect(page.getByText('25 minutes with the focus timer in the last 7 days.')).toBeVisible();

  const box = async (text: string) => {
    if (isMobile && !(await page.locator('#menu-search').isVisible())) await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.locator(isMobile ? '#menu-search' : '#header-search').fill(text);
  };
  await page.goto('./#/home');
  await box('functions');
  await page.locator('.kh-results:visible').getByRole('button', { name: /^Functions M/ }).click();
  await expect(page).toHaveURL(/#\/calendar\/2026-12-15$/);
  // Something from the past is not shown as late.
  await page.clock.setFixedTime(new Date(2026, 11, 20, 15));
  await page.reload();
  await box('functions');
  await expect(page.locator('.kh-results:visible').getByRole('button', { name: /^Functions/ })).toHaveText(/Functions\s*M, Tue 15 Dec/);
  await box('maths');
  await page.locator('.kh-results:visible').getByRole('button', { name: 'M', exact: true }).click();
  await expect(page).toHaveURL(/#\/subjects\/mathematik$/);
});

test('a subject starts at the top like every page, shows its newest marks first and leads to its course', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 20, 15));
  await page.goto('./#/grades');
  for (const [mark, day] of [['3', '2026-09-10'], ['2', '2026-10-01'], ['4', '2026-10-20'], ['1', '2026-11-10'], ['2', '2026-11-18']]) {
    await page.getByRole('combobox', { name: 'Subject' }).fill('Mathe');
    await page.getByRole('textbox', { name: 'Mark', exact: true }).fill(mark!);
    await page.getByLabel('Date').fill(day!);
    await page.getByRole('button', { name: 'Add mark' }).click();
    // The form stays open for the next one.
    await expect(page.getByRole('textbox', { name: 'Mark', exact: true })).toHaveValue('');
  }
  await page.goto('./#/subjects');
  const heading = await page.getByRole('heading', { level: 1, name: 'Subjects' }).boundingBox();
  await page.goto('./#/subjects/mathematik');
  const back = page.getByRole('main').getByRole('link', { name: 'All subjects' });
  await expect(back).toBeVisible();
  // A shared class name once pushed it down by the margin of a list in the library.
  expect((await back.boundingBox())!.y).toBeLessThanOrEqual(heading!.y + 2);

  const marks = page.getByTestId('subject-marks');
  await expect(marks.getByRole('button', { name: /^Delete/ })).toHaveCount(3);
  await marks.getByRole('button', { name: 'All 5 marks' }).click();
  await expect(marks.getByRole('button', { name: /^Delete/ })).toHaveCount(5);
  await marks.getByRole('button', { name: 'Show less' }).click();
  await expect(marks.getByRole('button', { name: /^Delete/ })).toHaveCount(3);
});

test('a subject gets another colour, everywhere and for good, and its usual one back', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 2, 15));
  await addTest(page, 'Deutsch', 'Essay', '2026-11-20');
  await page.goto('./#/subjects/deutsch');
  const head = page.locator('.cf-subject-head');
  await expect(head).toHaveAttribute('style', /--subject: 10\b/);
  await page.getByRole('button', { name: 'Change the colour' }).click();
  const colours = page.getByRole('radiogroup', { name: 'Colour for Deutsch' });
  await expect(colours.getByRole('radio')).toHaveCount(12);
  await expect(colours.getByRole('radio', { name: 'Red' })).toBeChecked();
  await colours.getByRole('radio', { name: 'Violet' }).check();
  await expect(head).toHaveAttribute('style', /--subject: 290\b/);
  await expect.poll(() => page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const get = open.result.transaction('kv').objectStore('kv').get('settings');
      get.onsuccess = () => done(get.result?.subjectHues?.deutsch);
    };
  }))).toBe(290);
  await page.goto('./#/homework');
  await page.reload();
  await expect(page.locator('.cf-task').first()).toHaveAttribute('style', /--subject: 290\b/);
  await page.goto('./#/subjects/deutsch');
  await page.getByRole('button', { name: 'Change the colour' }).click();
  await page.getByRole('button', { name: 'Usual colour' }).click();
  await expect(head).toHaveAttribute('style', /--subject: 10\b/);
});

test('a subject leads to its drills, and a test on commas to the right one', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 2, 15));
  await addTest(page, 'Deutsch', 'Kommasetzung', '2026-11-20');
  await page.goto('./#/subjects/deutsch');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Drills', exact: true }).click();
  await expect(main.getByRole('button', { name: 'German and English' })).toHaveAttribute('aria-pressed', 'true');
  await expect(main.getByRole('button', { name: 'German and English' })).toBeInViewport({ ratio: 1 });
  await expect(main.getByRole('link', { name: /Irregular verbs/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /Quadratic/ })).toHaveCount(0);
  await main.getByRole('button', { name: 'All', exact: true }).click();
  await main.getByRole('region', { name: /Kommasetzung/ }).getByRole('link', { name: /Set the commas/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set the commas');
});
