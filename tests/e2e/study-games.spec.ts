import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Memory, word search, word guess and Hangman: they take their terms from a course, play through,
// survive a reload, keep help rounds out of the records and show the terms afterwards.

const et = fileURLToPath(new URL('../../courses/elektrotechnik-grundlagen.json', import.meta.url));

/** The study record, read straight from the app's database. */
async function study(page: Page): Promise<any> {
  return page.evaluate(
    () =>
      new Promise((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('chess');
          get.onsuccess = () => done(get.result?.arcade?.study ?? null);
          get.onerror = () => fail(get.error);
        };
      })
  );
}

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(et);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(/Imported/)).toBeVisible();
}

/** Waits until the round on screen has been saved, and returns it. */
async function currentRound(page: Page, game: string): Promise<any> {
  await expect.poll(async () => (await study(page))?.[game]?.current?.terms?.length ?? 0).toBeGreaterThan(0);
  return (await study(page))[game].current;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

test('with no course that has terms, each game says what it needs and where to get it', async ({ page }) => {
  await page.goto('./#/games');
  for (const id of ['card-memory', 'card-wordsearch', 'card-wordguess', 'card-hangman']) await expect(page.getByTestId(id)).toBeVisible();
  await page.getByTestId('card-memory').getByRole('link', { name: 'Play' }).click();
  await expect(page.getByTestId('study-empty')).toContainText('at least 4 terms');
  // The game keyboard's styles once showed the closed shortcuts list on every page.
  await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeHidden();
  await page.getByTestId('study-empty').getByRole('link', { name: 'Import a course' }).click();
  await expect(page).toHaveURL(/#\/import$/);
});

test('Memory: match every pair, get a best and an achievement, then see the terms with their lessons', async ({ page }) => {
  const errors = watchErrors(page);
  await importCourse(page);
  await page.goto('./#/games/memory');
  await expect(page.getByTestId('study-course')).toHaveValue('elektrotechnik-grundlagen');
  const round = await currentRound(page, 'memory');
  expect(round.terms).toHaveLength(6);

  // A miss first: two cards of different pairs turn back.
  const cards = page.locator('.cf-memory-card');
  await expect(cards).toHaveCount(12);
  await page.locator('[data-pair="0"]').first().click();
  await page.locator('[data-pair="1"]').first().click();
  await expect(page.locator('.cf-memory-card.miss')).toHaveCount(2);
  await expect(page.getByTestId('memory-moves')).toContainText('1');
  // The meaning card never shows the term itself.
  const meaningCard = page.locator('[data-pair="0"]').nth(1);
  await meaningCard.click();
  await expect(page.locator('.cf-memory-card.miss')).toHaveCount(0);

  // A reload keeps the round.
  await page.reload();
  await expect(page.getByTestId('memory-moves')).toContainText('1');

  for (let p = 0; p < 6; p++) {
    const pair = page.locator(`[data-pair="${p}"]`);
    if (await pair.first().evaluate((el) => el.classList.contains('matched'))) continue;
    await pair.nth(0).click();
    await pair.nth(1).click();
    await expect(pair.nth(0)).toHaveClass(/matched/);
  }
  await expect(page.getByTestId('memory-result')).toContainText('All pairs in 7 moves');
  await expect(page.getByTestId('memory-result')).toContainText('Fewest moves yet!');
  await expect(page.getByTestId('achievement-toast')).toContainText('Good memory');
  const recap = page.getByTestId('study-recap');
  await expect(recap.locator('dt')).toHaveCount(6);
  const saved = await study(page);
  expect(saved.memory).toMatchObject({ played: 1, won: 1, bestMoves: 7 });
  expect(saved.memory.current).toBeUndefined();
  expect(saved.course).toBe('elektrotechnik-grundlagen');

  // "Open lesson" goes to the lesson that uses the term.
  const link = recap.getByRole('link', { name: 'Open lesson' }).first();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^#\/course\/elektrotechnik-grundlagen\/.+/);
  await link.click();
  await expect(page).toHaveURL(new RegExp(href!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));

  await page.goto('./#/games');
  await expect(page.getByTestId('card-memory')).toContainText('Best: 7 moves');
  expect(errors).toEqual([]);
});

test('Word search: find every word by dragging or tapping; a wrong line does not count', async ({ page }) => {
  const errors = watchErrors(page);
  await importCourse(page);
  await page.goto('./#/games/wordsearch');
  const round = await currentRound(page, 'wordsearch');
  const { placed, size } = round.search;
  expect(placed.length).toBe(round.terms.length);
  expect(round.terms.length).toBeGreaterThanOrEqual(6);
  // Without help the list shows meanings, not terms.
  await expect(page.getByTestId('words-clue').first()).not.toContainText(round.terms[0].term);

  // A line that is no word: the first and the second square of the grid.
  const cell = (i: number) => page.locator(`[data-cell="${i}"]`);
  const notAWord = [0, 1].map((i) => round.search.grid[i]).join('');
  if (!round.terms.some((t: any) => t.letters === notAWord)) {
    await cell(0).click();
    await cell(1).click();
    await expect(page.getByTestId('words-left')).toContainText(`Found 0 of ${placed.length}`);
  }

  // The first word by dragging across it (the whole grid on screen first, as a player would have it).
  await page.getByTestId('words-grid').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const first = placed[0];
  const a = await cell(first.cells[0]).boundingBox();
  const b = await cell(first.cells.at(-1)).boundingBox();
  await page.mouse.move(a!.x + a!.width / 2, a!.y + a!.height / 2);
  await page.mouse.down();
  await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('words-left')).toContainText(`Found 1 of ${placed.length}`);

  // The save finishes a moment after the counter moves.
  await expect.poll(async () => (await currentRound(page, 'wordsearch')).search.found.length).toBe(1);
  await page.reload();
  await expect(page.getByTestId('words-left')).toContainText(`Found 1 of ${placed.length}`);

  // The rest by tapping the last letter, then the first (backwards works too).
  for (const p of placed.slice(1)) {
    await cell(p.cells.at(-1)).click();
    await cell(p.cells[0]).click();
  }
  await expect(page.getByTestId('words-result')).toContainText('All words found');
  await expect(page.getByTestId('achievement-toast')).toContainText('Word finder');
  const saved = await study(page);
  expect(saved.wordsearch.won).toBe(1);
  expect(saved.wordsearch.bestMs).toBeGreaterThan(0);
  expect(size === 10 || size === 12).toBe(true);
  expect(errors).toEqual([]);
});

test('Word guess: letters are marked, a right guess wins, six misses lose and end the streak', async ({ page }) => {
  const errors = watchErrors(page);
  await importCourse(page);
  await page.goto('./#/games/wordguess');
  let round = await currentRound(page, 'wordguess');
  const answer: string = round.terms[0].letters;
  await expect(page.getByTestId('guess-clue')).not.toContainText(round.terms[0].term);

  // Too short: nothing happens. Then a wrong guess of the right length, typed on the screen keys.
  await page.getByTestId('letter-keys').getByRole('button', { name: 'Enter' }).click();
  expect((await study(page)).wordguess.current.guesses).toEqual([]);
  const wrong = answer.split('').reverse().join('') === answer ? 'Q'.repeat(answer.length) : answer.split('').reverse().join('');
  for (const ch of wrong) await page.locator(`[data-key="${ch}"]`).click();
  // The last letter key still has the focus: Enter on the keyboard sends the guess, it doesn't type that letter again.
  await page.keyboard.press('Enter');
  await expect(page.locator('.cf-guess-row.done')).toHaveCount(1);
  expect((await study(page)).wordguess.current.guesses).toEqual([wrong]);
  await expect(page.locator('.cf-guess-row.done .cf-guess-box[data-mark]')).toHaveCount(answer.length);

  // A reload keeps the guess; the right one typed on the keyboard wins.
  await page.reload();
  await expect(page.locator('.cf-guess-row.done')).toHaveCount(1);
  await page.keyboard.type(answer.toLowerCase());
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('guess-result')).toContainText('Solved on try 2');
  await expect(page.getByTestId('study-recap')).toContainText(round.terms[0].term);
  expect((await study(page)).wordguess).toMatchObject({ played: 1, won: 1, streak: 1, bestStreak: 1 });

  // Next term: six wrong tries lose.
  await page.getByRole('button', { name: 'Next term' }).click();
  round = await currentRound(page, 'wordguess');
  const next: string = round.terms[0].letters;
  for (let i = 0; i < 6; i++) {
    await page.keyboard.type('Q'.repeat(next.length));
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('guess-result')).toContainText(`The term was ${round.terms[0].term}`);
  expect((await study(page)).wordguess).toMatchObject({ played: 2, won: 1, streak: 0, bestStreak: 1 });
  expect(errors).toEqual([]);
});

test('Word guess with help: a letter is shown, and the win does not count', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/games/wordguess');
  const round = await currentRound(page, 'wordguess');
  await page.getByRole('switch', { name: 'Help mode' }).check();
  await page.getByRole('button', { name: 'Show a letter' }).click();
  await expect(page.locator('.cf-guess-box.hinted')).toHaveCount(1);
  await page.keyboard.type(round.terms[0].letters);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('guess-result')).toContainText("doesn't count");
  expect((await study(page)).wordguess).toMatchObject({ played: 1, won: 0, streak: 0 });
});

test('Hangman: right letters open, wrong ones draw, the round survives a reload', async ({ page }) => {
  const errors = watchErrors(page);
  await importCourse(page);
  await page.goto('./#/games/hangman');
  const round = await currentRound(page, 'hangman');
  const letters: string[] = [...new Set<string>(round.terms[0].letters)];
  const wrong = [...'QXJYVZKWPF'].filter((ch) => !letters.includes(ch)).slice(0, 2);

  for (const ch of wrong) await page.locator(`[data-key="${ch}"]`).click();
  await expect(page.getByTestId('hangman-left')).toContainText('5');
  await expect(page.locator(`[data-key="${wrong[0]}"]`)).toBeDisabled();

  await page.reload();
  await expect(page.getByTestId('hangman-left')).toContainText('5');
  for (const ch of letters) await page.keyboard.press(ch.toLowerCase() === ch ? ch : ch.toLowerCase());
  await expect(page.getByTestId('hangman-result')).toContainText('Got it!');
  await expect(page.getByTestId('hangman-word')).toContainText(round.terms[0].term.replace(/\s/g, ''));
  expect((await study(page)).hangman).toMatchObject({ played: 1, won: 1, streak: 1 });

  // Next term, then seven wrong letters.
  await page.getByRole('button', { name: 'Next term' }).click();
  const next = await currentRound(page, 'hangman');
  const misses = [...'QXJYVZKWPFBCGM'].filter((ch) => !next.terms[0].letters.includes(ch)).slice(0, 7);
  for (const ch of misses) await page.locator(`[data-key="${ch}"]`).click();
  await expect(page.getByTestId('hangman-result')).toContainText(`The term was ${next.terms[0].term}`);
  expect((await study(page)).hangman).toMatchObject({ played: 2, won: 1, streak: 0 });
  expect(errors).toEqual([]);
});

test('a unit can be picked; the choice is kept, and leaving a started round counts it as played', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/games/hangman');
  await currentRound(page, 'hangman');
  await page.locator('[data-key="Q"]').click();
  const unit = page.getByTestId('study-unit');
  const options = await unit.locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter(Boolean));
  expect(options.length).toBeGreaterThan(1);
  await unit.selectOption(options[1]!);
  await expect.poll(async () => (await study(page)).hangman.current?.moduleId).toBe(options[1]);
  expect((await study(page)).hangman.played).toBe(1);

  await page.reload();
  await expect(page.getByTestId('study-unit')).toHaveValue(options[1]!);
  // Another game starts on the same course and unit.
  await page.goto('./#/games/wordguess');
  await expect(page.getByTestId('study-course')).toHaveValue('elektrotechnik-grundlagen');

  // After picking a course, typing and Enter send a guess (Enter once stayed on the course list).
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(fileURLToPath(new URL('../../courses/datenbanken-erm.json', import.meta.url)));
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(/Imported/)).toBeVisible();
  await page.goto('./#/games/wordguess');
  // Read the list once the screen is up (WebKit can still be on the last page here).
  const courseOptions = page.getByTestId('study-course').locator('option');
  await expect.poll(() => courseOptions.evaluateAll((els) => els.filter((e) => (e as HTMLOptionElement).value).length)).toBeGreaterThan(1);
  const courses = await courseOptions.evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  const other = courses.find((c) => c && c !== 'elektrotechnik-grundlagen')!;
  // Letters typed into the old round must not carry over into the new one.
  await currentRound(page, 'wordguess');
  await expect(page.locator('.cf-guess-box').first()).toBeVisible();
  await page.keyboard.type('ZZ');
  await expect(page.locator('.cf-guess-box.filled')).toHaveCount(2);
  // A real tap leaves the list focused; selectOption alone does not.
  await page.getByTestId('study-course').focus();
  await page.getByTestId('study-course').selectOption(other);
  await expect.poll(async () => (await study(page)).wordguess.current?.courseId).toBe(other);
  const round = (await study(page)).wordguess.current;
  const letters: string = round.terms[0].letters;
  const miss = letters.startsWith('Q') ? 'X' : 'Q';
  await page.keyboard.type(miss.repeat(letters.length));
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await study(page)).wordguess.current?.guesses).toEqual([miss.repeat(letters.length)]);
});

test('German explanations: German terms, and the keyboard has the umlauts', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/games/memory');
  const english = await currentRound(page, 'memory');
  expect(english.terms.every((t: { term: string }) => /^[a-z]/.test(t.term) || t.term.startsWith('RMS') || t.term.startsWith('Ohm'))).toBe(true);

  await page.goto('./#/settings');
  await page.getByLabel('Explanation language').selectOption('de');
  await page.goto('./#/games/memory');
  await page.getByRole('button', { name: 'New round' }).click();
  await expect.poll(async () => (await study(page)).memory.current.terms.every((t: { term: string }) => /^[A-ZÄÖÜ]|^(elektrische|spezifischer) /.test(t.term))).toBe(true);

  await page.goto('./#/games/hangman');
  await currentRound(page, 'hangman');
  await expect(page.locator('[data-key="Ä"]')).toBeVisible();
  await expect(page.locator('[data-key="Z"]').first()).toBeVisible();
});

test('the study games fit a 360 pixel wide phone without sideways scrolling', async ({ page }) => {
  await importCourse(page);
  await page.setViewportSize({ width: 360, height: 740 });
  for (const game of ['', 'memory', 'wordsearch', 'wordguess', 'hangman']) {
    await page.goto(`./#/games${game ? '/' + game : ''}`);
    await expect(page.locator('main h1').first()).toBeVisible();
    if (game) await currentRound(page, game);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide, game || 'hub').toBeLessThanOrEqual(0);
  }
});

test('Hangman: a lost term is marked to review and comes back first, until it is won', async ({ page }) => {
  const errors = watchErrors(page);
  await importCourse(page);
  await page.goto('./#/games/hangman');
  const miss = async (term: { letters: string }) => {
    for (const ch of [...'QXJYVZKWPFBCGM'].filter((c) => !term.letters.includes(c)).slice(0, 7)) await page.locator(`[data-key="${ch}"]`).click();
  };
  const solve = async (term: { letters: string }) => {
    for (const ch of new Set(term.letters)) await page.locator(`[data-key="${ch}"]`).click();
  };

  const lost = (await currentRound(page, 'hangman')).terms[0];
  await miss(lost);
  await expect(page.getByTestId('hangman-result')).toContainText(`The term was ${lost.term}`);
  await expect(page.getByTestId('study-recap').getByTestId('study-due')).toHaveText('To review');
  expect((await study(page)).missed['elektrotechnik-grundlagen']).toEqual([lost.id]);

  // Never the same term twice running, so another one comes between.
  await page.getByRole('button', { name: 'Next term' }).click();
  await expect.poll(async () => (await study(page)).hangman.current?.terms[0].id).not.toBe(lost.id);
  const other = (await study(page)).hangman.current.terms[0];
  await solve(other);
  await expect(page.getByTestId('hangman-result')).toContainText('Got it!');
  await expect(page.getByTestId('study-recap').getByTestId('study-due')).toHaveCount(0);

  // Then the lost term is dealt again; winning it clears the mark, and it survives a reload in between.
  await page.getByRole('button', { name: 'Next term' }).click();
  await expect.poll(async () => (await study(page)).hangman.current?.terms[0].id).toBe(lost.id);
  await page.reload();
  await solve(lost);
  await expect(page.getByTestId('hangman-result')).toContainText('Got it!');
  await expect.poll(async () => (await study(page)).missed).toBeUndefined();
  expect(errors).toEqual([]);
});
