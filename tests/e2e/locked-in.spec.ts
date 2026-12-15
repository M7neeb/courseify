import { test, expect, type Page } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Successive relearning: a question is "locked in" once it is answered right on three separate
// days. The count survives a reload and shows on the Review page and next to the skill.

const DAY = 24 * 60 * 60 * 1000;
const course = {
  schemaVersion: 2,
  id: 'lock',
  title: 'Lock course',
  modules: [{ id: 'm1', title: 'Unit one', lessons: [{ id: 'l1', title: 'Lesson one', blocks: [{ id: 'quiz1', type: 'quiz', questions: [{ id: 'q1', kind: 'multiple-choice', prompt: 'Pick right', options: ['Right', 'Wrong'], answer: 0 }] }] }] }]
};

async function practise(page: Page) {
  await page.goto('./#/exercise/lock/l1');
  for (let step = 0; step < 20; step += 1) {
    if (await page.getByRole('region', { name: 'Results' }).isVisible()) return;
    if (!(await page.locator('.question[data-state="right"]').isVisible())) {
      await page.getByRole('radio', { name: 'Right', exact: true }).click();
      await page.getByRole('button', { name: 'Check', exact: true }).click();
    }
    await page.getByRole('button', { name: /Next question|See results/ }).click();
  }
  throw new Error('The practice set never reached its results.');
}

test('a question is locked in after three separate days right', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const start = new Date(2026, 11, 1, 10).getTime();
  await page.clock.setFixedTime(new Date(start));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'lock.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();

  await practise(page);
  // Twice on one day still counts once.
  await practise(page);
  await page.goto('./#/review');
  await expect(page.getByTestId('review-locked')).toContainText('Locked in: 0 of 1 questions');

  for (const day of [3, 6]) {
    await page.clock.setFixedTime(new Date(start + day * DAY));
    await page.reload();
    await practise(page);
  }
  await page.goto('./#/review');
  await page.reload();
  await expect(page.getByTestId('review-locked')).toContainText('Locked in: 1 of 1 questions');
  await page.goto('./#/unit/lock/m1');
  await expect(page.getByTestId('skill-locked')).toHaveText('Locked in: 1 of 1 questions');
  expect(errors).toEqual([]);
});
