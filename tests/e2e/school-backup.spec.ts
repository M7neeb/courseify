import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('a backup file carries marks, homework, the timetable and own cards to a new device', async ({ page, browser }) => {
  await page.goto('./#/grades');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Maths');
  await page.getByRole('textbox', { name: 'Mark', exact: true }).fill('2');
  await page.getByRole('button', { name: 'Add mark' }).click();
  await expect(page.getByTestId('grade-subject')).toHaveCount(1);
  await page.goto('./#/homework');
  await page.getByLabel('What do you have to do?').fill('Page 43');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('task')).toHaveCount(1);
  await page.goto('./#/calendar');
  await page.getByRole('button', { name: 'Add a date' }).click();
  await page.getByLabel('What is it?').fill('Class trip');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('calendar-event')).toBeVisible();

  await page.goto('./#/timetable');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Physics');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('school-day')).toHaveCount(1);
  await page.goto('./#/my-cards');
  await page.getByLabel('Front', { exact: true }).fill('der Hund');
  await page.getByLabel('Back', { exact: true }).fill('the dog');
  await page.getByRole('button', { name: 'Add card' }).click();
  await expect(page.getByTestId('own-deck')).toHaveCount(1);

  await page.goto('./#/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download full backup' }).click()]);
  const file = await readFile((await download.path())!);

  const other = await browser.newContext();
  const fresh = await other.newPage();
  const base = page.url().split('#')[0]!;
  await fresh.goto(`${base}#/import`);
  await fresh.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: file });
  fresh.once('dialog', (d) => void d.accept());
  await fresh.getByRole('button', { name: 'Restore backup' }).click();
  await expect(fresh.getByRole('main').getByText('Backup restored.')).toBeVisible();
  for (const [route, id, text] of [['grades', 'grade-subject', 'Maths'], ['homework', 'task', 'Page 43'], ['timetable', 'school-day', 'Physics'], ['calendar', 'calendar-event', 'Class trip'], ['my-cards', 'own-deck', 'General']] as const) {
    await fresh.goto(`${base}#/${route}`);
    await fresh.reload();
    await expect(fresh.getByTestId(id)).toContainText(text);
  }
  await other.close();
});
