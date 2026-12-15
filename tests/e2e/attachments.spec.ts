import { test, expect } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Exam tasks with attachments (Anlagen): wide screens show the documents beside the questions,
// phones open each one full screen and go back to the task.

const course = {
  schemaVersion: 2,
  id: 'anl',
  title: 'Exam with attachments',
  modules: [
    {
      id: 'm1',
      title: 'Unit',
      lessons: [
        {
          id: 'l1',
          title: 'Quote for a customer',
          blocks: [
            {
              id: 'quiz1',
              type: 'quiz',
              attachments: [
                { title: 'Customer letter', body: 'We need **12 laptops** for our new office.' },
                { title: 'Price list', body: '| Item | Price |\n|---|---|\n| Laptop | 800 EUR |\n| Mouse | 20 EUR |' }
              ],
              questions: [{ id: 'q1', kind: 'numeric', prompt: 'What do the laptops cost in total (attachments 1 and 2)? In EUR.', answer: 9600 }]
            }
          ]
        }
      ]
    }
  ]
};

test('attachments sit next to the task and can be switched', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'anl.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/anl/l1');

  const pane = page.getByTestId('quiz-attachments');
  await expect(pane).toBeVisible();
  await expect(page.getByTestId('attachment-tab')).toHaveCount(2);
  await page.getByTestId('attachment-tab').nth(1).click();

  if (isMobile) {
    const sheet = page.getByTestId('attachment-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('table')).toContainText('800 EUR');
    await sheet.getByRole('button', { name: 'Back to the task' }).click();
    await expect(sheet).toBeHidden();
  } else {
    await expect(page.getByTestId('attachment-body').locator('table')).toContainText('800 EUR');
    // Wide screen: the documents are a column to the right of the questions.
    await page.setViewportSize({ width: 1400, height: 900 });
    const q = await page.locator('.question').first().boundingBox();
    const a = await pane.boundingBox();
    expect(a!.x).toBeGreaterThan(q!.x + q!.width - 1);
  }

  await page.getByRole('textbox').first().fill('9600');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.locator('.question[data-state="right"]')).toBeVisible();
  expect(errors).toEqual([]);
});
