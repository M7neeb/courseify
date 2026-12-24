import { test, expect } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Fixing a question in the app: a wrong answer key and a typo are corrected under the question,
// the fix is saved in the course, survives a reload, and clears the question's report.

const course = {
  schemaVersion: 2,
  id: 'editc',
  title: 'Edit course',
  modules: [
    {
      id: 'm1',
      title: 'Unit',
      lessons: [
        {
          id: 'l1',
          title: 'Lesson',
          blocks: [
            {
              id: 'quiz1',
              type: 'quiz',
              questions: [
                { id: 'q1', kind: 'multiple-choice', prompt: 'Capitl of France?', options: ['Paris', 'Lyon'], answer: 1 },
                { id: 'q2', kind: 'short-answer', prompt: 'Unit of resistance?', answer: ['ohm'] }
              ]
            }
          ]
        }
      ]
    }
  ]
};

test('fix a wrong answer key and a typo, then the right answer counts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'editc.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/editc/l1');

  // First report it, so we can see the fix clears the report.
  await page.getByRole('button', { name: 'Report a problem with this question' }).click();
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page.getByText('Reported.', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Edit question' }).click();
  const form = page.getByTestId('edit-question');
  await form.getByLabel('Question').fill('Capital of France?');
  await form.getByLabel('Answer 1 is right').check();
  await form.getByLabel('Explanation (shown after answering)').fill('Paris has been the capital for centuries.');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The course now has your fix.')).toBeVisible();
  await expect(page.locator('.question-prompt').first()).toHaveText('Capital of France?');

  await page.reload();
  await expect(page.locator('.question-prompt').first()).toHaveText('Capital of France?');
  await page.getByRole('radio', { name: 'Paris' }).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.locator('.question[data-state="right"]')).toBeVisible();
  const why = page.getByRole('button', { name: 'Show the explanation' });
  if (await why.isVisible()) await why.click();
  await expect(page.getByText('Paris has been the capital for centuries.')).toBeVisible();

  await page.goto('./#/settings/editc');
  await expect(page.getByText('Reported questions (0)')).toBeVisible();
  expect(errors).toEqual([]);
});

test('an empty question is not saved', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'editc.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/editc/l1');
  await page.getByRole('button', { name: 'Edit question' }).click();
  await page.getByTestId('edit-question').getByLabel('Question').fill('   ');
  await page.getByTestId('edit-question').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toHaveText('The question cannot be empty.');
});

test('a question with a list of right answers shows and can be edited', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'editc.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/editc/l1');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(page.locator('.question-prompt').first()).toHaveText('Unit of resistance?');
  await page.getByRole('button', { name: 'Edit question' }).click();
  const accepted = page.getByTestId('edit-question').getByLabel('Accepted answers, one per line');
  await expect(accepted).toHaveValue('ohm');
  await accepted.fill('ohm\nΩ');
  await page.getByTestId('edit-question').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The course now has your fix.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a fix the device cannot store is not called saved', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'editc.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/editc/l1');
  await page.getByRole('button', { name: 'Edit question' }).click();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      if (this.name === 'courses') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  const form = page.getByTestId('edit-question');
  await form.getByLabel('Question').fill('Capital of France?');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toContainText('could not be stored');
  await expect(form.getByLabel('Question')).toHaveValue('Capital of France?');
  await expect(page.getByText('Saved. The course now has your fix.')).toHaveCount(0);
});
