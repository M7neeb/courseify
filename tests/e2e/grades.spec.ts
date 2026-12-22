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
