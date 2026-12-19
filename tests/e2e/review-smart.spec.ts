import { test, expect, type Page } from '@playwright/test';

// The daily review asks one question per idea a day, mixes lessons, and lists questions that keep
// being forgotten with a way back to their lesson. The learner's history comes from a backup file.

const NOW = new Date(2026, 11, 10, 10);
const LONG_AGO = new Date(2026, 9, 1, 10).toISOString();
const DUE = new Date(2026, 11, 1, 10).toISOString();

const tf = (id: string, prompt: string, variantGroup?: string) => ({ id, kind: 'true-false', prompt, answer: true, ...(variantGroup ? { variantGroup } : {}) });
const course = {
  schemaVersion: 2,
  id: 'smart',
  title: 'Smart review',
  modules: [
    {
      id: 'm1',
      title: 'Unit one',
      lessons: [
        { id: 'l1', title: 'Cells', blocks: [{ id: 'b1', type: 'quiz', questions: [tf('q1', 'Cells have a membrane.', 'membrane'), tf('q2', 'A membrane surrounds every cell.', 'membrane'), tf('q3', 'Cells can divide.')] }] },
        { id: 'l2', title: 'Energy', blocks: [{ id: 'b2', type: 'quiz', questions: [tf('q4', 'Mitochondria release energy.'), tf('q5', 'ATP carries energy.')] }] }
      ]
    }
  ]
};

const card = (questionId: string, skillId: string, lapses = 0) => ({
  questionId,
  skillId,
  due: DUE,
  stability: 2,
  difficulty: 5,
  scheduledDays: 5,
  reps: 6,
  lapses,
  state: 2,
  lastReview: LONG_AGO
});

const backup = {
  kind: 'course-app-backup',
  schemaVersion: 2,
  exportedAt: LONG_AGO,
  courses: [course],
  progress: [],
  courseMeta: [],
  settings: {},
  mastery: [
    {
      courseId: 'smart',
      skills: {},
      mistakes: [],
      updatedAt: LONG_AGO,
      cards: { q1: card('q1', 'l1'), q2: card('q2', 'l1'), q3: card('q3', 'l1'), q4: card('q4', 'l2', 5), q5: card('q5', 'l2', 4) }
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

test('one question per idea a day, lessons mixed, and slipping questions lead back to their lesson', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await restore(page);
  await page.goto('./#/review');

  // Five cards are due, but q1 and q2 ask the same thing: only one of them comes today.
  const today = page.locator('.cf-today-review');
  await expect(today).toContainText('4 questions are due');
  await expect(today).toContainText('1 look-alike question comes back on another day.');

  // The session alternates lessons instead of asking all of "Cells" first.
  await today.getByRole('button', { name: 'Start review' }).click();
  const prompts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const prompt = page.locator('.question-prompt').first();
    await expect(prompt).toBeVisible();
    prompts.push((await prompt.innerText()).trim());
    await page.getByRole('radio', { name: 'True', exact: true }).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await page.getByRole('button', { name: /Next question|See results/ }).click();
  }
  expect(prompts.filter((p) => /membrane/i.test(p))).toHaveLength(1);
  const lessonOf = (p: string) => (/Mitochondria|ATP/.test(p) ? 'l2' : 'l1');
  for (let i = 1; i < 3; i++) expect(lessonOf(prompts[i]!)).not.toBe(lessonOf(prompts[i - 1]!));
  await page.getByRole('button', { name: 'Back to the list' }).click();

  // "Energy" questions were forgotten 4 and 5 times after being learned.
  const slipping = page.getByRole('region', { name: 'Keeps slipping' });
  await expect(slipping).toBeVisible();
  await expect(slipping.getByRole('listitem')).toHaveCount(1);
  await expect(slipping.getByRole('listitem')).toContainText('Energy');
  await expect(slipping.getByRole('listitem')).toContainText('2 questions');
  await slipping.getByRole('button', { name: 'Read the lesson again' }).click();
  await expect(page).toHaveURL(/#\/course\/smart\/l2/);
  expect(errors).toEqual([]);
});
