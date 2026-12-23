import { expect, test, type Locator } from '@playwright/test';

// Saving takes a moment. What is typed for the next entry in that moment must stay.

/** Sends the form and types on before anything else can happen. */
const sendAndType = (field: Locator, next: string) =>
  field.evaluate((el: HTMLInputElement | HTMLTextAreaElement, text) => {
    el.closest('form')!.requestSubmit();
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, next);

test('a note, homework, a mark and a card keep what is typed while the one before is saved', async ({ page }) => {
  await page.goto('./#/notes');
  const note = page.getByLabel('New note');
  await note.click();
  await page.getByRole('combobox', { name: 'Subject' }).fill('Maths');
  await note.fill('First note');
  await sendAndType(note, 'Second note');
  await expect(page.getByTestId('subject-note')).toContainText('First note');
  await expect(note).toHaveValue('Second note');

  await page.goto('./#/homework');
  const task = page.getByLabel('What do you have to do?', { exact: false });
  await task.fill('First task');
  await sendAndType(task, 'Second task');
  await expect(page.getByTestId('task')).toContainText('First task');
  await expect(task).toHaveValue('Second task');

  await page.goto('./#/grades');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Maths');
  const mark = page.getByLabel('Mark', { exact: true });
  await mark.fill('2');
  await sendAndType(mark, '3');
  await expect(page.locator('.toast')).toContainText('Mark added to Maths.');
  await expect(mark).toHaveValue('3');

  await page.goto('./#/my-cards');
  const front = page.getByLabel('Front', { exact: true });
  await front.fill('One');
  await page.getByLabel('Back', { exact: true }).fill('Eins');
  await sendAndType(front, 'Two');
  await expect(page.locator('.toast')).toContainText('added');
  await expect(front).toHaveValue('Two');
});
