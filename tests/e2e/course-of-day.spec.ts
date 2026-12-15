import { test, expect, type Page } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// The course of the day: six questions dealt from the course and the date, a grid made from the
// first answer to each, one result per day, and a share text with squares but no answers.

const lessons = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
  id: `l${n}`,
  title: `Lesson ${n}`,
  blocks: [{ id: `quiz${n}`, type: 'quiz', questions: [{ id: `q${n}`, kind: 'multiple-choice', prompt: `Question ${n}?`, options: [`Right ${n}`, `Wrong ${n}`], answer: 0 }] }]
}));
const course = { schemaVersion: 2, id: 'daily', title: 'Daily course', modules: [{ id: 'm1', title: 'Unit', lessons }] };

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'daily.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  // No "Why?" step, so each question is one check.
  await page.goto('./#/settings');
  const why = page.getByLabel(/Ask "Why\?"/);
  if ((await why.count()) && (await why.isChecked())) await why.uncheck();
}

/** The weekly boss wins, read straight from the app's database. */
function savedBoss(page: Page): Promise<unknown> {
  return page.evaluate(
    () =>
      new Promise((done) => {
        const req = indexedDB.open('course-app');
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('chess');
          get.onsuccess = () => done(get.result?.arcade?.boss ?? null);
        };
      })
  );
}

/** Answers right until the boss is beaten (the result replaces the quiz at the last hit). */
async function answerUntilBeaten(page: Page) {
  const quiz = page.locator('.block.quiz');
  for (let i = 0; i < 6; i++) {
    const n = (await quiz.locator('.question-prompt').first().innerText()).match(/Question (\d)/)![1];
    await quiz.getByRole('radio', { name: `Right ${n}` }).check();
    await quiz.getByRole('button', { name: 'Check', exact: true }).click();
    if (i < 5) await quiz.getByRole('button', { name: /Next question|See results/ }).first().click();
  }
}

/** Answers the six questions: wrong first on the ones listed, right everywhere else. */
async function play(page: Page, missFirst: number[], count = 6, endSet = true) {
  const quiz = page.locator('.block.quiz');
  for (let i = 0; i < count; i++) {
    const prompt = (await quiz.locator('.question-prompt').first().innerText()).match(/Question (\d)/)![1];
    if (missFirst.includes(i)) {
      await quiz.getByRole('radio', { name: `Wrong ${prompt}` }).check();
      await quiz.getByRole('button', { name: 'Check', exact: true }).click();
    }
    await quiz.getByRole('radio', { name: `Right ${prompt}` }).check();
    await quiz.getByRole('button', { name: 'Check', exact: true }).click();
    const why = quiz.getByRole('button', { name: 'Show the explanation' });
    if (await why.isVisible()) await why.click();
    await quiz.getByRole('button', { name: /Next question|See results/ }).first().click();
  }
  if (endSet) await page.getByRole('button', { name: 'Continue' }).click();
}

test('play the course of the day, see the grid, share it, and the day keeps its first result', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await importCourse(page);
  await page.goto('./#/games');
  await expect(page.getByTestId('card-course')).toContainText('Course of the day');
  await page.getByTestId('card-course').getByRole('link', { name: 'Play' }).click();
  await expect(page.getByTestId('daily-course-select')).toHaveValue('daily');
  await page.getByTestId('daily-start').click();
  await play(page, [1, 4]);

  const result = page.getByTestId('daily-result');
  await expect(result).toContainText('4 of 6 right first time');
  await expect(result.locator('.cf-daily-square')).toHaveCount(6);
  await expect(result.locator('.cf-daily-square[data-mark="w"]')).toHaveCount(2);

  await result.getByTestId('share-result').click();
  const shared = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  if (shared) {
    expect(shared).toContain('Courseify · Daily course ·');
    expect(shared).toContain('4/6');
    expect(shared).not.toContain('Right');
  }

  // Practising again does not change the day's grid, and it survives a reload.
  await result.getByTestId('daily-again').click();
  await play(page, []);
  await expect(page.getByTestId('daily-result')).toContainText('4 of 6 right first time');
  await page.reload();
  await expect(page.getByTestId('daily-result')).toContainText('4 of 6 right first time');
  await page.goto('./#/games');
  await expect(page.getByTestId('card-course')).toContainText('Today: 4 of 6 right first time');
  expect(errors).toEqual([]);
});

test('without a course with questions, the course of the day says what it needs', async ({ page }) => {
  await page.goto('./#/games/course');
  await expect(page.getByTestId('daily-empty')).toBeVisible();
});

test('the weekly boss: built from answered questions, hearts lost on misses, a win is kept for the week', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await importCourse(page);
  await page.goto('./#/games/boss');
  await expect(page.getByTestId('boss-empty')).toBeVisible();

  // Answering the course of the day gives the boss its questions.
  await page.goto('./#/games/course');
  await page.getByTestId('daily-start').click();
  await play(page, [0, 2]);
  await page.goto('./#/games');
  await expect(page.getByTestId('card-boss')).toContainText('Weekly boss');
  await page.getByTestId('card-boss').getByRole('link', { name: 'Play' }).click();
  await page.getByTestId('boss-start').click();
  await expect(page.getByTestId('boss-bar')).toContainText('Boss: 6 of 6');
  await expect(page.getByTestId('boss-hearts')).toHaveAttribute('data-hearts', '3');

  // Three misses lose the fight.
  const quiz = page.locator('.block.quiz');
  for (let i = 0; i < 3; i++) {
    const n = (await quiz.locator('.question-prompt').first().innerText()).match(/Question (\d)/)![1];
    await quiz.getByRole('radio', { name: `Wrong ${n}` }).check();
    await quiz.getByRole('button', { name: 'Check', exact: true }).click();
    if (i < 2) {
      await quiz.getByRole('radio', { name: `Right ${n}` }).check();
      await quiz.getByRole('button', { name: 'Check', exact: true }).click();
      await quiz.getByRole('button', { name: /Next question|See results/ }).first().click();
    }
  }
  await expect(page.getByTestId('boss-result')).toHaveAttribute('data-won', 'false');

  // A clean fight wins, and the week remembers it.
  await page.getByTestId('boss-result').getByRole('button', { name: 'Fight again' }).click();
  await expect(page.getByTestId('boss-hearts')).toHaveAttribute('data-hearts', '3');
  // The last right answer ends the fight before the quiz's own end screen.
  await answerUntilBeaten(page);
  await expect(page.getByTestId('boss-result')).toHaveAttribute('data-won', 'true');
  await expect.poll(() => savedBoss(page)).not.toBeNull();
  await page.reload();
  await expect(page.getByTestId('boss-beaten')).toBeVisible();
  await page.goto('./#/games');
  await expect(page.getByTestId('card-boss')).toContainText('Beaten this week');
  expect(errors).toEqual([]);
});
