import { expect, test, type Page } from '@playwright/test';

const WORDS: Record<string, string> = { 'the dog': 'der Hund', 'the cat': 'die Katze', 'the hand': 'die Hand', 'the house': 'das Haus', although: 'obwohl', necessary: 'notwendig' };
const BACK = Object.fromEntries(Object.entries(WORDS).map(([a, b]) => [b, a]));
const answer = (asked: string) => WORDS[asked] ?? BACK[asked]!;

async function makeDeck(page: Page) {
  await page.goto('./#/my-cards');
  await page.getByRole('button', { name: 'Many at once' }).click();
  await page.getByLabel('One card per line').fill(Object.entries(WORDS).map(([a, b]) => `${a} - ${b}`).join('\n'));
  await page.locator('.cf-add-cards > div:not([hidden])').getByLabel('Deck', { exact: true }).fill('Unit 4');
  await page.getByRole('button', { name: 'Add cards' }).click();
  await expect(page.getByTestId('own-deck')).toContainText('Unit 4');
}
const asked = async (page: Page) => (await page.locator('.cf-word-asked').innerText()).trim();

/** One turn, right or with what is given. */
async function turn(page: Page, instead?: string) {
  const word = await asked(page);
  const right = answer(word);
  if (await page.locator('.cf-word-options').isVisible()) {
    const options = page.locator('.cf-word-options button');
    await (instead ? options.filter({ hasNotText: right }).first() : options.filter({ hasText: right })).click();
  } else {
    await page.getByRole('textbox', { name: 'Your answer' }).fill(instead ?? right);
    await page.getByRole('button', { name: 'Check' }).click();
  }
  return word;
}
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();

test('learn a deck until it sticks: pick, write, the other way round, and go on after closing the app', async ({ page }) => {
  test.setTimeout(60_000);
  await makeDeck(page);
  await page.getByTestId('own-deck').click();
  await page.getByRole('link', { name: /Learn until it sticks/ }).click();
  const bar = page.getByRole('progressbar');
  await expect(bar).toHaveAttribute('aria-valuenow', '0');

  // The first one goes wrong: the right one is marked, and it waits for a tap.
  const first = await turn(page, 'x');
  await expect(page.locator('.cf-word-verdict')).toContainText('Not yet');
  await expect(page.locator('.cf-word-options button.right')).toContainText(answer(first));
  await next(page);
  expect(await asked(page)).not.toBe(first);

  // A right one goes on by itself.
  const second = await turn(page);
  await expect(page.locator('.cf-word-asked')).not.toHaveText(second);

  let slip = false;
  for (let i = 0; i < 60; i++) {
    if (!(await page.locator('.cf-word-asked').isVisible())) break;
    if (!slip && (await page.locator('.cf-word-field').isVisible())) {
      const word = await asked(page);
      const right = answer(word);
      if (right.length > 6) {
        slip = true;
        await turn(page, right.slice(0, 4) + right.slice(5));
        await expect(page.locator('.cf-word-verdict')).toContainText('Almost right');
        await expect(page.locator('.cf-letters mark')).toHaveText(right[4]!);
        await next(page);
        // Close the app and come back: nothing starts over.
        const share = await bar.getAttribute('aria-valuenow');
        await page.goto('./#/my-cards/deck/Unit%204');
        await page.reload();
        await expect(page.getByRole('link', { name: /Go on, \d of 6 stick/ })).toBeVisible();
        await page.getByRole('link', { name: /Go on/ }).click();
        await expect(bar).toHaveAttribute('aria-valuenow', share!);
        continue;
      }
    }
    await turn(page);
    await next(page);
  }
  expect(slip).toBe(true);
  await expect(page.getByRole('heading', { name: 'All 6 stick' })).toBeVisible();
  await expect(page.locator('.cf-word-list')).toContainText(first);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // What was learned counts for the daily cards too, each card with its own result.
  await page.goto('./#/my-cards/deck/Unit%204');
  await expect(page.getByTestId('own-card').filter({ hasText: first })).toContainText(/Back /);
  await expect(page.getByTestId('own-card').filter({ hasText: 'Not studied yet' })).toHaveCount(0);
  await page.goto('./#/my-cards');
  await expect(page.getByText('No cards left for today.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No cards left for today.')).toBeVisible();
});

test('a practice test on a deck: written on one page, a mark, and the wrong ones learned next', async ({ page }) => {
  await makeDeck(page);
  await page.goto('./#/my-cards/test/Unit%204');
  await page.getByRole('button', { name: 'Start the test' }).click();
  const rows = page.locator('.cf-deck-paper li');
  await expect(rows).toHaveCount(6);
  await expect(rows.first().getByRole('textbox')).toBeFocused();
  const words = await rows.locator('label').allInnerTexts();
  for (const [i, w] of words.entries()) {
    const right = answer(w.trim());
    await rows.nth(i).getByRole('textbox').fill(i === 0 ? 'xyz' : i === 1 ? '' : right);
    if (i === 2) {
      await rows.nth(i).getByRole('textbox').press('Enter');
      await expect(rows.nth(3).getByRole('textbox')).toBeFocused();
    }
  }
  await expect(page.getByText('5 of 6 written')).toBeVisible();
  // The letter keys above must not slip away under the finger.
  await page.getByRole('button', { name: 'Hand in' }).click();
  await expect(page.locator('.cf-deck-result')).toContainText('4 of 6 points');
  await expect(rows.nth(1)).toContainText('Nothing written');
  await rows.nth(0).getByRole('button', { name: /count it as right/ }).click();
  await expect(page.locator('.cf-deck-result')).toContainText('5 of 6 points');
  await page.getByRole('button', { name: 'Learn the one that was wrong' }).click();
  await expect(page.locator('.cf-word-asked')).toBeVisible();
  await expect(page.getByText('0 of 1 stick')).toBeVisible();
});

test('a deck gets a voice for its sides, and keeps it', async ({ page }) => {
  await makeDeck(page);
  await page.goto('./#/my-cards/deck/Unit%204');
  await page.getByText('Pronunciation, name, delete').click();
  await page.getByLabel('Read the front aloud in').selectOption('en-GB');
  // Written, not only shown.
  await page.waitForFunction(async () => {
    const db = await new Promise<IDBDatabase>((r) => { const q = indexedDB.open('course-app'); q.onsuccess = () => r(q.result); });
    const cards = await new Promise<{ voice?: string }[]>((r) => { const q = db.transaction('kv').objectStore('kv').get('ownCards'); q.onsuccess = () => r(q.result ?? []); });
    db.close();
    return cards.length > 0 && cards.every((c) => c.voice === 'en-GB');
  });
  await page.reload();
  await page.getByText('Pronunciation, name, delete').click();
  await expect(page.getByLabel('Read the front aloud in')).toHaveValue('en-GB');
  await page.goto('./#/my-cards/learn/Unit%204');
  if (await page.evaluate(() => 'speechSynthesis' in window)) await expect(page.locator('.cf-word .cf-say-btn')).toBeVisible();
});

test('the plan of a vocabulary test takes the list of words and leads to learning them', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 2, 15));
  await page.goto('./#/calendar/2026-11-12');
  await page.getByRole('button', { name: 'Add homework or a test' }).click();
  await page.getByRole('radio', { name: 'Test' }).check();
  await page.getByLabel('What is it about?', { exact: false }).fill('Vokabeltest Unit 4');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Englisch');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('calendar-test')).toContainText('Unit 4');
  await page.goto('./#/homework');
  await page.getByRole('link', { name: /plan/i }).first().click();
  const words = page.getByRole('region', { name: 'Words for this test' });
  await words.getByText('Put in the list of words').click();
  await words.getByLabel('One card per line').fill('the dog - der Hund\nthe cat - die Katze');
  await words.getByRole('button', { name: 'Add cards' }).click();
  await expect(words).toContainText('2 cards');
  await words.getByRole('link', { name: 'Learn until it sticks' }).click();
  await turn(page);
  await next(page);
  await page.goBack();
  await expect(words.getByRole('link', { name: 'Go on learning' })).toBeVisible();
  await expect(words).toContainText('0 of 2 stick');

  // A study session leads to the same words.
  await page.goto('./#/session');
  const start = page.getByRole('button', { name: /^Start/ }).first();
  await start.click();
  await expect(page.getByRole('link', { name: 'Study the cards' })).toBeVisible();
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(page.getByRole('link', { name: 'Learn the words' })).toHaveAttribute('href', /#\/my-cards\/learn\//);
});
