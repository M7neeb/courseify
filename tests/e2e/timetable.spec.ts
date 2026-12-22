import { test, expect } from '@playwright/test';

test('timetable: the next lesson carries on, homework is due in it, and Home shows the next school day', async ({ page }) => {
  // A Monday afternoon.
  await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/timetable');
  const subject = page.getByRole('combobox', { name: 'Subject' });
  await page.getByLabel('Room', { exact: false }).fill('B12');
  await subject.fill('Maths');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByLabel('From')).toHaveValue('09:30');
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('11:00');
  await page.getByLabel('To', { exact: true }).fill('09:00');
  await expect(page.getByRole('alert')).toContainText('has to end after it starts');
  await page.getByLabel('To', { exact: true }).fill('10:15');
  await subject.fill('English');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('combobox', { name: 'Day' }).selectOption('Thursday');
  await subject.fill('Physics');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('school-day')).toHaveCount(2);
  await expect(page.getByTestId('school-day').first()).toContainText('Monday');
  await expect(page.getByTestId('school-day').first()).toContainText('Today');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.goto('./#/homework');
  const due = page.getByLabel('Due', { exact: true });
  await expect(due).toHaveValue('2026-12-15');
  await subject.fill('maths');
  await expect(due).toHaveValue('2026-12-21');
  await expect(page.getByText('Your next maths lesson.')).toBeVisible();
  // A day picked by hand stays, whatever the subject.
  await due.fill('2026-12-18');
  await subject.fill('Physics');
  await expect(due).toHaveValue('2026-12-18');

  await page.goto('./#/home');
  await page.reload();
  // Monday's lessons are over, so Thursday comes next.
  await expect(page.getByRole('region', { name: 'Coming up' })).toContainText(/Thu 17 Dec, 10:15\s+Physics/);

  // Over the holidays nothing before the first day back shows, also after closing the app.
  await page.goto('./#/timetable');
  await page.getByLabel('First day back').fill('0002-01-07');
  await expect(page.getByLabel('First day back')).toHaveValue('0002-01-07');
  await page.getByLabel('First day back').fill('2027-01-07');
  await page.getByLabel('First day back').blur();
  await expect(page.getByRole('button', { name: 'End the holidays now' })).toBeVisible();
  await page.goto('./#/homework');
  await page.reload();
  await subject.fill('Maths');
  await expect(due).toHaveValue('2027-01-11');
  await page.goto('./#/home');
  await expect(page.getByRole('region', { name: 'Coming up' })).toContainText(/Thu 7 Jan, 10:15/);

  await page.goto('./#/timetable');
  await page.getByRole('button', { name: 'End the holidays now' }).click();
  await expect(page.getByLabel('First day back')).toHaveValue('');
  await page.getByRole('button', { name: 'Edit Physics, Thursday 10:15' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('school-day')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('school-day')).toHaveCount(2);
});
