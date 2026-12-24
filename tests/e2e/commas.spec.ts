import { expect, test } from '@playwright/test';

// Setting commas by tapping the words they belong after.

const course = {
  schemaVersion: 2,
  id: 'commas',
  title: 'Commas',
  language: 'en',
  version: '1.0',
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
                { id: 'q1', kind: 'comma', prompt: 'Set the missing commas.', answer: 'The film, which we saw yesterday, was boring.', explanation: 'The part in the middle needs two.' },
                { id: 'q2', kind: 'comma', prompt: 'Set the missing commas, if there are any.', answer: 'He is taller than his father.', explanation: 'None here.' }
              ]
            }
          ]
        }
      ]
    }
  ]
};

test('commas are set and taken away by tapping; a wrong try says how many are missing or too many', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'commas.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/commas/l1');

  const quiz = page.locator('.block.quiz').last();
  const word = (w: string) => quiz.getByRole('button', { name: `${w}, comma after it`, exact: true });
  const check = quiz.getByRole('button', { name: 'Check', exact: true });
  await expect(quiz.locator('.cf-commas-line')).toHaveText(/^\s*The film which we saw yesterday was boring\.\s*$/);
  await word('film').click();
  await word('we').click();
  await expect(word('we')).toHaveAttribute('aria-pressed', 'true');
  await check.click();
  await expect(quiz.getByText('One is still missing. One is too many.')).toBeVisible();
  await word('we').click();
  await expect(word('we')).toHaveAttribute('aria-pressed', 'false');
  await word('yesterday').click();
  await check.click();
  await expect(quiz.locator('.question[data-state="right"]')).toBeVisible();
  await expect(quiz.locator('.cf-commas-line')).toHaveText(/The film, which we saw yesterday, was boring\./);
  await expect(quiz.locator('.cf-commas-line button')).toHaveCount(0);

  // One button leads on, in the place where Check was.
  await expect(check).toHaveCount(0);
  await expect(quiz.getByRole('button', { name: 'Skip', exact: true })).toHaveCount(0);
  await expect(quiz.getByRole('button', { name: 'Next question' })).toHaveCount(1);

  // The answer is still there after a reload; the next sentence needs no comma at all.
  await page.reload();
  await quiz.getByRole('button', { name: /^(Next|Continue)/ }).first().click();
  await expect(quiz.locator('.cf-commas-line')).toHaveText(/He is taller than his father\./);
  await check.click();
  await expect(quiz.locator('.question[data-state="right"]')).toBeVisible();
  expect(errors).toEqual([]);
});
