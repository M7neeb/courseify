import { test, expect, type Page } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// The quiz duel: two players on one phone take turns, only the first answer counts, and nothing
// from a duel is written to the course's answers or mastery.

const lessons = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
  id: `l${n}`,
  title: `Lesson ${n}`,
  blocks: [{ id: `quiz${n}`, type: 'quiz', questions: [{ id: `q${n}`, kind: 'multiple-choice', prompt: `Question ${n}?`, options: [`Right ${n}`, `Wrong ${n}`], answer: 0 }] }]
}));
const course = { schemaVersion: 2, id: 'duelc', title: 'Duel course', modules: [{ id: 'm1', title: 'Unit', lessons }] };

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'duel.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
}

/** What the course has saved: answered question ids and mastery cards. */
function saved(page: Page): Promise<{ answers: string[]; cards: string[] }> {
  return page.evaluate(
    () =>
      new Promise((done) => {
        const req = indexedDB.open('course-app');
        req.onsuccess = () => {
          const tx = req.result.transaction(['progress', 'mastery']);
          const p = tx.objectStore('progress').get('duelc');
          const m = tx.objectStore('mastery').get('duelc');
          tx.oncomplete = () => done({ answers: Object.keys(p.result?.answers ?? {}), cards: Object.keys(m.result?.cards ?? {}) });
        };
      })
  );
}

async function turn(page: Page, right: boolean, last: boolean) {
  await page.getByTestId('duel-ready').click();
  const quiz = page.locator('.block.quiz');
  const n = (await quiz.locator('.question-prompt').first().innerText()).match(/Question (\d)/)![1];
  await quiz.getByRole('radio', { name: `${right ? 'Right' : 'Wrong'} ${n}` }).check();
  await quiz.getByRole('button', { name: 'Check', exact: true }).click();
  // A first wrong answer stands, even when it is then put right.
  await expect(page.getByTestId('duel-verdict')).toHaveText(right ? 'Right, one point.' : 'Wrong, no point. You can still try until you find the answer.');
  if (!right) {
    // Duels have no hints, so the quiz must not offer one.
    await expect(quiz.locator('.encourage')).toHaveText('Not quite - try again');
    await quiz.getByRole('radio', { name: `Right ${n}` }).check();
    await quiz.getByRole('button', { name: 'Check', exact: true }).click();
  }
  await page.getByTestId('duel-next').click();
  if (!last) await expect(page.getByTestId('duel-handoff')).toBeVisible();
}

test('two players duel on one phone; first answers count and nothing is saved', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await importCourse(page);
  await page.goto('./#/games');
  await page.getByTestId('card-duel').getByRole('link', { name: 'Play' }).click();
  await expect(page.getByTestId('duel-course-select')).toHaveValue('duelc');
  await page.getByTestId('duel-name-a').fill('Ann');
  await page.getByTestId('duel-name-b').fill('Ben');
  await page.getByTestId('duel-start').click();
  await expect(page.getByTestId('duel-handoff')).toContainText('Ann starts.');
  await expect(page.locator('.block.quiz')).toHaveCount(0);

  // Eight questions: four rounds. Ann gets three right, Ben two.
  const plan = [true, false, true, true, false, true, true, false];
  for (let i = 0; i < plan.length; i++) {
    if (i > 0) await expect(page.getByTestId('duel-handoff')).toContainText(`Pass the phone to ${i % 2 ? 'Ben' : 'Ann'}.`);
    await turn(page, plan[i], i === plan.length - 1);
  }
  const result = page.getByTestId('duel-result');
  await expect(result).toContainText('Ann wins');
  await expect(result).toContainText('3 to 2');
  await expect(result).toHaveAttribute('data-winner', '0');
  await expect(page.getByTestId('duel-points-0')).toHaveText('3');
  await expect(page.getByTestId('duel-points-1')).toHaveText('2');

  expect(await saved(page)).toEqual({ answers: [], cards: [] });

  await page.getByTestId('duel-rematch').click();
  await expect(page.getByTestId('duel-points-0')).toHaveText('0');
  await expect(page.getByTestId('duel-handoff')).toContainText('Ann starts.');
  expect(errors).toEqual([]);
});

test('without a big enough course the duel says what it needs', async ({ page }) => {
  await page.goto('./#/games/duel');
  await expect(page.getByTestId('duel-empty')).toContainText('at least six questions');
});
