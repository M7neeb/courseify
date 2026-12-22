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

async function restore(page: Page, data: object = backup) {
  await page.clock.setFixedTime(NOW);
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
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

// The learner answered "Mitochondria release energy" wrong twice before.
const withWrongAnswers = {
  ...backup,
  mastery: [
    {
      ...backup.mastery[0]!,
      mistakes: [
        { questionId: 'q4', skillId: 'l2', moduleId: 'm1', given: false, correct: false, at: LONG_AGO },
        { questionId: 'q4', skillId: 'l2', moduleId: 'm1', given: false, correct: false, at: LONG_AGO }
      ]
    }
  ]
};

test('slipping questions can be rewritten in a chat, and the rewrite keeps their history', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard reading needs Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await restore(page, withWrongAnswers);
  await page.goto('./#/review');

  const slipping = page.getByRole('region', { name: 'Keeps slipping' });
  await slipping.getByRole('button', { name: 'Copy a prompt to rewrite them' }).click();
  await expect(slipping.getByRole('status')).toHaveText('Copied. Paste it into a chat, then import the reply.');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain('Mitochondria release energy.');
  expect(prompt).toContain('ATP carries energy.');
  expect(prompt).toContain('Forgotten 5 times');
  expect(prompt).toContain('What I answered instead: false');
  expect(prompt).not.toContain('Cells can divide.');

  // The chat's reply, imported like any other.
  const reply = { courseId: 'smart', questions: [{ ...tf('q4', 'Mitochondria release energy.'), explanation: 'Think of a power station inside the cell.' }] };
  await slipping.getByRole('button', { name: 'Go to Import' }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: 'reply.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(reply)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('1 question(s) in "Smart review" are fixed.')).toBeVisible();

  // Same id, so the question keeps its place on the list until it is learned.
  await page.goto('./#/review');
  await expect(page.getByRole('region', { name: 'Keeps slipping' }).getByRole('listitem')).toContainText('2 questions');
});

test('when copying is blocked, the rewrite prompt is shown for copying by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) }, configurable: true });
    document.execCommand = () => false;
  });
  await restore(page);
  await page.goto('./#/review');
  const slipping = page.getByRole('region', { name: 'Keeps slipping' });
  await slipping.getByRole('button', { name: 'Copy a prompt to rewrite them' }).click();
  const box = slipping.getByRole('textbox', { name: 'Copy a prompt to rewrite them' });
  await expect(box).toBeVisible();
  await expect(box).toHaveValue(/Mitochondria release energy\./);
  await expect(box).toBeFocused();
  expect(await box.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)).toBeGreaterThan(100);
});

test('the week ahead shows, and an archived course rests on the review page as on Home', async ({ page }) => {
  const later = (days: number) => new Date(2026, 11, 10 + days, 8).toISOString();
  const cards = { q1: card('q1', 'l1'), q3: { ...card('q3', 'l1'), due: later(2) }, q4: { ...card('q4', 'l2'), due: later(2) }, q5: { ...card('q5', 'l2'), due: later(30) } };
  const data = { ...backup, mastery: [{ ...backup.mastery[0], cards }] };
  await page.setViewportSize({ width: 320, height: 640 });
  await restore(page, data);
  await page.goto('./#/review');
  const week = page.getByRole('region', { name: 'The next 7 days' });
  await expect(week.getByRole('listitem')).toHaveText([/1\s*Today/, /0\s*Fri/, /2\s*Sat/, /0/, /0/, /0/, /0/]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await restore(page, { ...data, courseMeta: [{ courseId: 'smart', archived: true, updatedAt: NOW.toISOString() }] });
  await page.goto('./#/review');
  await expect(page.getByRole('heading', { name: "Today's review" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start review' })).toHaveCount(0);
  await expect(week).toHaveCount(0);
});

test('an archived course keeps out of the mistakes, their badge and the games', async ({ page }) => {
  const progress = [{ courseId: 'smart', completedLessons: [], answers: { q4: { given: false, correct: false, attempts: 1, at: LONG_AGO } }, updatedAt: LONG_AGO }];
  const badge = page.locator('.cf-tab-badge, .cf-count').filter({ visible: true });
  await restore(page, { ...backup, progress });
  await page.goto('./#/games/course');
  await expect(page.getByTestId('daily-start')).toBeVisible();
  await page.goto('./#/review');
  await expect(badge.first()).toHaveText('1');

  await restore(page, { ...backup, progress, courseMeta: [{ courseId: 'smart', archived: true, updatedAt: NOW.toISOString() }] });
  await page.goto('./#/review');
  await expect(page.getByRole('heading', { name: "Today's review" })).toBeVisible();
  await expect(badge).toHaveCount(0);
  await page.goto('./#/games/course');
  await expect(page.getByTestId('daily-empty')).toBeVisible();
});
