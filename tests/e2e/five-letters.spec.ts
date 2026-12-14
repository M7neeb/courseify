import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dailyWord, wordList, type WordFile } from '../../src/core/fiveLetters.ts';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Five letters: the daily word in English and German, practice words, the streak across days, and
// everything surviving a reload.

const words = (lang: string) => wordList(JSON.parse(readFileSync(new URL(`../../src/assets/words/five-${lang}.json`, import.meta.url), 'utf8')) as WordFile);
const en = words('en');
const de = words('de');

async function five(page: Page): Promise<any> {
  return page.evaluate(
    () =>
      new Promise((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('chess');
          get.onsuccess = () => done(get.result?.arcade?.five ?? null);
          get.onerror = () => fail(get.error);
        };
      })
  );
}

/** A real word that is not the answer. */
const wrong = (list: typeof en, answer: string, n = 0) => list.answers.filter((w) => w !== answer)[n]!;

async function guess(page: Page, word: string) {
  // The word list loads when the game opens; wait for the row to type into.
  await expect(page.locator('.cf-guess-row.live')).toBeVisible();
  await page.keyboard.type(word);
  await page.keyboard.press('Enter');
}

function rowText(page: Page, row: number) {
  return page.getByTestId('five-board').locator('.cf-guess-row').nth(row);
}

test('the daily word: a made-up word is refused, guesses stay after a reload, solving it counts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-10T09:00:00'));
  const answer = dailyWord(en, '2026-12-10');
  await page.goto('./#/games');
  await page.getByTestId('card-five').getByRole('link', { name: 'Play' }).click();
  await expect(page.getByTestId('five-daily')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('five-lang')).toHaveValue('en');

  await guess(page, 'QXZQV');
  await expect(page.getByTestId('five-note')).toHaveText('Not in the word list');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
  await guess(page, 'HOU');
  await expect(page.getByTestId('five-note')).toHaveText('Five letters, please');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');

  const first = wrong(en, answer);
  await guess(page, first);
  await expect(rowText(page, 0)).toHaveClass(/done/);
  await expect.poll(async () => (await five(page))?.daily?.en?.guesses).toEqual([first]);

  await page.reload();
  await expect(rowText(page, 0)).toContainText(first.split('').join(''));
  // Typing on the on-screen keys works as well as the keyboard.
  for (const ch of answer) await page.locator(`.cf-lkeys [data-key="${ch}"]`).click();
  await page.locator('.cf-lkeys').getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByTestId('five-result')).toContainText('Solved on try 2');
  await expect(page.getByText('First word')).toBeVisible();
  await expect(page.getByTestId('five-streak')).toHaveText('Days in a row: 1');
  await expect(page.getByTestId('five-tries').locator('li.now')).toContainText('2');
  await expect.poll(async () => (await five(page))?.stats?.en?.won).toBe(1);

  // Coming back the same day shows the solved word, and the card on the Games page says so.
  await page.reload();
  await page.getByTestId('five-daily').click();
  await expect(page.getByTestId('five-result')).toContainText('Solved on try 2');
  await page.goto('./#/games');
  await expect(page.getByTestId('card-five')).toContainText("Today's word solved on try 2");
  const rec = await five(page);
  expect(rec.stats.en).toMatchObject({ played: 1, won: 1, streak: 1, lastWin: '2026-12-10' });
  expect(errors).toEqual([]);
});

test('the streak grows on the next day and resets after a lost day', async ({ page }) => {
  for (const [day, solve, streak] of [
    ['2026-12-10', true, 1],
    ['2026-12-11', true, 2],
    ['2026-12-12', false, 0]
  ] as const) {
    await page.clock.setFixedTime(new Date(`${day}T20:00:00`));
    await page.goto('./#/games/five');
    await page.reload();
    const answer = dailyWord(en, day);
    if (solve) {
      await guess(page, answer);
      await expect(page.getByTestId('five-result')).toContainText('Solved on try 1');
    } else {
      for (let i = 0; i < 6; i++) {
        await guess(page, wrong(en, answer, i));
        await expect(rowText(page, i)).toHaveClass(/done/);
      }
      await expect(page.getByTestId('five-result')).toContainText(`The word was ${answer}`);
    }
    await expect(page.getByTestId('five-streak')).toHaveText(`Days in a row: ${streak}`);
  }
  const rec = await five(page);
  expect(rec.stats.en).toMatchObject({ played: 3, won: 2, bestStreak: 2, streak: 0 });
});

test('practice gives new words that do not touch the daily streak', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T09:00:00'));
  await page.goto('./#/games/five');
  await page.getByTestId('five-practice').click();
  await expect(page.getByTestId('five-solved')).toHaveText('Solved: 0 of 0');
  await expect(page.getByTestId('five-board')).toBeVisible();
  // Enter right after tapping Practice sends the guess; it once went to the Practice button.
  await guess(page, wrong(en, '', 3));
  await expect.poll(async () => (await five(page))?.practice?.guesses?.length).toBe(1);
  const answer = (await five(page)).practice.answer;
  // Reopening starts on today's word; the practice word waits with its guess.
  await page.reload();
  await expect(page.getByTestId('five-daily')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('five-practice').click();
  await expect(rowText(page, 0)).toHaveClass(/done/);
  await guess(page, answer);
  await expect(page.getByTestId('five-result')).toContainText('Solved on try');
  await expect(page.getByTestId('five-solved')).toHaveText('Solved: 1 of 1');
  await page.getByTestId('five-next').click();
  await expect(page.getByTestId('five-result')).toBeHidden();
  await expect(rowText(page, 0)).not.toHaveClass(/done/);
  const rec = await five(page);
  expect(rec.stats.en.played).toBe(0);
  expect(rec.practice.answer).not.toBe(answer);
});

test('German: umlaut keys, German words, and the language is remembered', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T09:00:00'));
  await page.goto('./#/games/five');
  await page.getByTestId('five-lang').focus();
  await page.getByTestId('five-lang').selectOption('de');
  await expect(page.getByTestId('five-board')).toHaveAttribute('data-lang', 'de');
  // Picking the language must not keep Enter on the language list.
  await expect(page.getByTestId('five-lang')).not.toBeFocused();
  await expect(page.locator('.cf-lkeys [data-key="Ä"]')).toBeVisible();
  const answer = dailyWord(de, '2026-12-10');
  await guess(page, 'HOUSE');
  await expect(page.getByTestId('five-note')).toHaveText('Not in the word list');
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
  await guess(page, answer === 'TISCH' ? 'BLUME' : 'TISCH');
  await expect(rowText(page, 0)).toHaveClass(/done/);
  // The save is written a moment after the row turns; reloading sooner can beat it.
  await expect.poll(async () => (await five(page))?.daily?.de?.guesses?.length).toBe(1);
  await page.reload();
  await expect(page.getByTestId('five-lang')).toHaveValue('de');
  await expect(rowText(page, 0)).toHaveClass(/done/);
  // English keeps its own daily word and streak.
  await page.getByTestId('five-lang').selectOption('en');
  await expect(rowText(page, 0)).not.toHaveClass(/done/);
});

test('fits a 360px phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./#/games/five');
  await expect(page.getByTestId('five-board')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
