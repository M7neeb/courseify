import { test, expect, type Page } from '@playwright/test';

// A unit with nothing to practise (reading only, or only a warm-up quiz) unlocks the next unit as if
// complete, but it is not progress: no screen may show it as a percentage or lift the course number.

const course = {
  schemaVersion: 2,
  id: 'mixed-units',
  title: 'Mixed units',
  modules: [
    {
      id: 'm1',
      title: 'Practice unit',
      lessons: [
        { id: 'm1-l1', title: 'First lesson', blocks: [{ id: 'b1', type: 'quiz', questions: [{ id: 'q1', kind: 'true-false', prompt: 'Is water wet?', answer: true }] }] },
        { id: 'm1-l2', title: 'Second lesson', blocks: [{ id: 'b2', type: 'quiz', questions: [{ id: 'q2', kind: 'true-false', prompt: 'Is fire cold?', answer: false }] }] }
      ]
    },
    { id: 'm2', title: 'Reading unit', lessons: [{ id: 'm2-l1', title: 'Just reading', blocks: [{ id: 'b3', type: 'text', levels: { normal: 'Some text to read.' } }] }] },
    {
      id: 'm3',
      title: 'Warm-up unit',
      lessons: [{ id: 'm3-l1', title: 'Guessing', blocks: [{ id: 'b4', type: 'quiz', pretest: true, questions: [{ id: 'w1', kind: 'true-false', prompt: 'Guess: is the sky green?', answer: false }] }] }]
    }
  ]
};

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'mixed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Mixed units”.')).toBeVisible();
}

test('units without quizzes never show progress on any screen', async ({ page }) => {
  await importCourse(page);
  // The Detailed layout shows every number there is.
  await page.goto('./#/settings');
  await page.locator('.cf-layout-choice', { hasText: 'Detailed' }).click();

  // Library: nothing practised, so 0% - not the 67% the old unit average made of two "complete" units.
  await page.goto('./#/library');
  await expect(page.locator('.cf-library-extra').first()).toContainText('0%');

  // Home: the course reads 0%, and only the practice unit has a bar.
  await page.goto('./#/home');
  const group = page.locator('.cf-course-group', { has: page.getByRole('heading', { name: 'Mixed units' }) });
  await expect(group.getByRole('progressbar').first()).toHaveAttribute('aria-valuenow', '0');
  await expect(group.locator('.cf-timeline li')).toHaveCount(3);
  await expect(group.locator('.cf-timeline li').nth(0).locator('.cf-unit-extra')).toHaveCount(1);
  await expect(group.locator('.cf-timeline li').nth(1).locator('.cf-unit-extra')).toHaveCount(0);
  await expect(group.locator('.cf-timeline li').nth(2).locator('.cf-unit-extra')).toHaveCount(0);

  // Unit pages: a bar only where there is something to master.
  await page.goto('./#/unit/mixed-units/m1');
  await expect(page.getByRole('progressbar', { name: 'Unit mastery: 0%' })).toBeVisible();
  for (const id of ['m2', 'm3']) {
    await page.goto(`./#/unit/mixed-units/${id}`);
    await expect(page.locator('.cf-unit-title')).toBeVisible();
    await expect(page.locator('.cf-unit-bar')).toHaveCount(0);
    await expect(page.getByText(/Unit mastery: 100%/)).toHaveCount(0);
  }

  // The warm-up quiz's results show no unit bar (it was 100% before).
  await page.goto('./#/course/mixed-units/m3-l1');
  await page.getByRole('radio', { name: 'False' }).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByText(/Unit mastery: 100%/)).toHaveCount(0);

  // Progress: the units say "No practice" instead of a percentage.
  await page.goto('./#/stats');
  const row = page.getByRole('main').locator('details.cf-prog-course', { hasText: 'Mixed units' }).first();
  // Nothing begun yet, so the subjects lie under "Not begun yet", which is open then.
  await row.locator('summary').click();
  await expect(row.locator('.cf-prog-unit')).toHaveCount(3);
  await expect(row.locator('.cf-prog-unit').nth(1)).toContainText('No practice');
  await expect(row.locator('.cf-prog-unit').nth(2)).toContainText('No practice');
  await expect(row.locator('summary .cf-percent')).toHaveText('0%');
});
