import { test, expect } from '@playwright/test';

test('marks give an average, say what is needed next, and are still there after closing the app', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/grades');
  const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const value = page.getByRole('textbox', { name: 'Mark', exact: true });
  await page.getByRole('combobox', { name: 'Subject' }).fill('Maths');
  await value.fill('9');
  await page.getByRole('button', { name: 'Add mark' }).click();
  await expect(page.getByRole('alert')).toContainText('Marks go from 1 to 6');
  await value.fill('3');
  await page.getByRole('button', { name: 'Add mark' }).click();
  await page.getByTestId('grade-subject').getByText('What do I need next?').click();
  await expect(page.getByLabel('Average I want')).toHaveValue('2.4');
  await page.getByTestId('grade-subject').getByText('What do I need next?').click();
  // The subject stays for the next mark.
  await expect(value).toHaveValue('');
  await value.fill('2,5');
  await page.getByRole('combobox', { name: 'Counts' }).selectOption({ label: '2 times' });
  await page.getByLabel('What was it?', { exact: false }).fill('Test on circuits');
  await page.getByRole('button', { name: 'Add mark' }).click();
  const maths = page.getByTestId('grade-subject');
  await expect(maths.getByRole('listitem')).toHaveCount(2);
  await expect(maths).toContainText('Average 2.67');
  await expect(maths).toContainText('counts 2 times');
  expect(await noSideways()).toBe(true);

  await maths.getByText('What do I need next?').click();
  await expect(maths.getByRole('status')).toHaveText('You need a 1.6 or better.');
  await expect(maths.getByLabel('Average I want')).toHaveValue('2.4');
  await maths.getByLabel('Average I want').fill('1.0');
  await expect(maths.getByRole('status')).toHaveText("One test isn't enough for that.");
  expect(await noSideways()).toBe(true);

  await page.reload();
  await expect(maths).toContainText('Average 2.67');
  await maths.getByRole('button', { name: 'Edit Test on circuits, 2.5' }).click();
  await maths.getByRole('textbox', { name: 'Mark', exact: true }).fill('1');
  await maths.getByRole('button', { name: 'Save' }).click();
  await expect(maths).toContainText('Average 1.67');
  await maths.getByRole('button', { name: 'Delete Test on circuits, 1' }).click();
  await expect(maths).toContainText('Average 3');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(maths).toContainText('Average 1.67');
});

test('with many subjects each is one line that opens, and what is close to a better grade is named', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const at = '2026-11-01T10:00:00.000Z';
      const mark = (subject: string, value: number, n: number) => ({ id: `${subject}${n}`, subject, name: `Test ${n}`, value, scale: 'marks', weight: n === 1 ? 2 : 1, date: `2026-11-0${n}`, createdAt: at, changedAt: at });
      const tx = open.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put([['German/Communication', 2.6, 2.6, 2.4], ['Maths', 1, 1, 1], ['English', 4, 4, 4], ['Physics', 3, 3, 3]].flatMap(([subject, ...values]) => (values as number[]).map((v, i) => mark(subject as string, v, i + 1))), 'marks');
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.goto('./#/grades');
  await page.reload();
  const rows = page.getByTestId('grade-subject');
  await expect(rows).toHaveCount(4);
  for (const box of await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(box).toBeLessThan(100);
  const german = page.getByRole('region', { name: 'German/Communication' });
  await expect(german.locator('.cf-grades-marks')).toContainText('Latest marks: 2.6; 2.6; 2.4');
  await expect(page.getByTestId('grades-close').getByRole('listitem')).toHaveText([/German\/Communication\s*With a 2\.2 or better, the 3 becomes a 2\./]);
  await expect(german.getByRole('button')).toHaveCount(0);
  await german.locator('summary').first().click();
  await german.getByRole('button', { name: 'Edit Test 3, 2.4' }).click();
  await german.getByRole('textbox', { name: 'Mark', exact: true }).fill('1.5');
  await german.getByRole('button', { name: 'Save' }).click();
  // It stays open while its marks change, and is no longer close: it is there.
  await expect(german.getByRole('button', { name: 'Edit Test 3, 1.5' })).toBeVisible();
  await expect(page.getByTestId('grades-close')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
