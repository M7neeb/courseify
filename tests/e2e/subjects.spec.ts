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
