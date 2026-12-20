import { test, expect, type Page } from '@playwright/test';

// A lesson opens with due questions from the lessons before it. Answering them is a real review:
// the question is scheduled again, so the next visit has nothing to ask.

const NOW = new Date(2026, 11, 20, 10);
const LONG_AGO = new Date(2026, 9, 1, 10).toISOString();
const DUE = new Date(2026, 11, 1, 10).toISOString();

const course = {
  schemaVersion: 2,
  id: 'recall',
  title: 'Recall course',
  modules: [
    {
      id: 'm1',
      title: 'Unit one',
      lessons: [
        { id: 'l1', title: 'Cells', blocks: [{ id: 'b1', type: 'quiz', questions: [{ id: 'q1', kind: 'true-false', prompt: 'Cells have a membrane.', answer: true }] }] },
        {
          id: 'l2',
          title: 'Energy',
          blocks: [
            { id: 't2', type: 'text', levels: { normal: 'Mitochondria release energy.' } },
            { id: 'b2', type: 'quiz', questions: [{ id: 'q2', kind: 'true-false', prompt: 'ATP carries energy.', answer: true }] }
          ]
        }
      ]
    }
  ]
};

const backup = {
  kind: 'course-app-backup',
  schemaVersion: 2,
  exportedAt: LONG_AGO,
  courses: [course],
  progress: [],
  courseMeta: [],
  settings: { gatingMode: 'free', showWarmups: false },
  mastery: [
    {
      courseId: 'recall',
      skills: {},
      mistakes: [],
      updatedAt: LONG_AGO,
      cards: { q1: { questionId: 'q1', skillId: 'l1', due: DUE, stability: 3, difficulty: 5, scheduledDays: 5, reps: 3, lapses: 0, state: 2, lastReview: LONG_AGO } }
    }
  ]
};

async function restore(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('main').getByText('Backup restored.')).toBeVisible();
}

test('a lesson starts with a due question from an earlier lesson, and answering it schedules it again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await restore(page);

  // The first lesson has nothing before it.
  await page.goto('./#/course/recall/l1');
  await expect(page.locator('.lesson-content')).toBeVisible();
  await expect(page.getByRole('region', { name: 'From earlier lessons' })).toHaveCount(0);

  await page.goto('./#/course/recall/l2');
  const recall = page.getByRole('region', { name: 'From earlier lessons' });
  await expect(recall).toBeVisible();
  await expect(recall).toContainText('Cells have a membrane.');
  await expect(recall).not.toContainText('ATP carries energy.');
  await recall.getByRole('radio', { name: 'True', exact: true }).click();
  await recall.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(recall.locator('.question[data-state="right"]')).toBeVisible();

  // It counted as today's review and is no longer due.
  await page.goto('./#/review');
  await expect(page.locator('.cf-today-review')).toContainText('1 of 20 reviews done today.');
  await page.goto('./#/course/recall/l2');
  await expect(page.locator('.lesson-content')).toContainText('Mitochondria release energy.');
  await expect(page.getByRole('region', { name: 'From earlier lessons' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the recall can be skipped, and turned off in Settings', async ({ page }) => {
  await restore(page);
  await page.goto('./#/course/recall/l2');
  const recall = page.getByRole('region', { name: 'From earlier lessons' });
  await recall.getByRole('button', { name: 'Skip to the lesson' }).click();
  await expect(recall).toHaveCount(0);

  await page.goto('./#/settings');
  await page.getByLabel('Questions from earlier lessons before a lesson').uncheck();
  await page.goto('./#/course/recall/l2');
  await expect(page.locator('.lesson-content')).toContainText('Mitochondria release energy.');
  await expect(page.getByRole('region', { name: 'From earlier lessons' })).toHaveCount(0);
});
