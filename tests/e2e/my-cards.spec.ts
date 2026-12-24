import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));

const noSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

async function openMore(page: Page) {
  const more = page.locator('details', { hasText: 'Pronunciation, name, delete' });
  if ((await more.getAttribute('open')) === null) await more.locator('summary').click();
}

async function addCard(page: Page, front: string, back: string, deck?: string) {
  await page.getByLabel('Front', { exact: true }).fill(front);
  await page.getByLabel('Back', { exact: true }).fill(back);
  if (deck !== undefined) await page.getByLabel('Deck', { exact: true }).first().fill(deck);
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.getByLabel('Front', { exact: true })).toHaveValue('');
}

test('write cards, study them, and find them scheduled after closing the app', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/my-cards');
  await addCard(page, 'der Hund', 'the dog', 'German / 1');
  // The deck stays chosen for the next card.
  await addCard(page, 'die Katze', 'the cat');
  await expect(page.getByTestId('own-deck')).toHaveCount(1);
  await expect(page.getByTestId('own-deck')).toContainText('2 cards, 2 for today');
  expect(await noSideways(page)).toBe(true);

  await page.getByRole('link', { name: "Study today's cards" }).click();
  // Miss the first card: it comes back within the round.
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.getByRole('button', { name: /^Not yet/ })).toContainText('tomorrow');
  expect(await noSideways(page)).toBe(true);
  await page.getByRole('button', { name: /^Not yet/ }).click();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: /^Got it/ }).click();
  }
  await expect(page.getByText('Done for today')).toBeVisible();
  await expect(page.getByText('1 of 2 cards known', { exact: false })).toBeVisible();

  await page.goto('./#/my-cards');
  await page.reload();
  await expect(page.getByText('No cards left for today.')).toBeVisible();
  await page.getByTestId('own-deck').click();
  await expect(page.getByRole('heading', { name: 'German / 1' })).toBeVisible();
  await expect(page.getByTestId('own-card').filter({ hasText: 'Back tomorrow' })).toHaveCount(1);
  await expect(page.getByTestId('own-card').filter({ hasText: /Back on/ })).toHaveCount(1);
});

test('paste a list, fix a card, delete and undo, rename and delete the deck', async ({ page }) => {
  await page.goto('./#/my-cards');
  await page.getByRole('button', { name: 'Many at once' }).click();
  await page.getByLabel('One card per line').fill(Array.from({ length: 30 }, (_, i) => `word ${i} - meaning ${i}`).join('\n'));
  await expect(page.getByText('30 cards', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add cards' }).click();
  await expect(page.getByText('10 more new cards wait')).toBeVisible();
  await expect(page.getByTestId('own-deck')).toContainText('General');
  await page.getByTestId('own-deck').click();

  await page.getByPlaceholder('Search this deck').fill('meaning 17');
  const card = page.getByTestId('own-card');
  await expect(card).toHaveCount(1);
  await card.getByRole('button', { name: 'Edit word 17' }).click();
  await card.getByLabel('Back', { exact: true }).fill('meaning 17 fixed');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card).toContainText('meaning 17 fixed');
  await card.getByRole('button', { name: 'Delete word 17' }).click();
  await expect(page.getByText('29 cards', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card).toContainText('meaning 17 fixed');

  await openMore(page);
  await page.getByRole('button', { name: 'Rename' }).click();
  await page.getByLabel('Name of the deck').fill('Lektion 3');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lektion 3', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.getByText('30 cards', { exact: false })).toBeVisible();
  page.once('dialog', (d) => void d.accept());
  await openMore(page);
  await page.getByRole('button', { name: 'Delete deck' }).click();
  // The message comes once the deletion is saved.
  await expect(page.getByText('Deck Lektion 3 deleted.')).toBeVisible();
  await expect(page.getByTestId('own-deck')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'New cards' })).toBeVisible();
  await expect(page.getByTestId('own-deck')).toHaveCount(0);
});

test('cards come from a lesson and from a course, show on Review, and survive a backup', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Networking basics”.')).toBeVisible();

  await page.goto('./#/course/networking-basics/m1-l1');
  await page.getByText('Make a flashcard').click();
  await addCard(page, 'What does ARP do?', 'IP to MAC');
  await page.goto('./#/cards/networking-basics');
  await page.getByRole('button', { name: 'Add to my cards' }).click();
  await expect(page.getByText(/cards added to My cards/)).toBeVisible();
  await page.getByRole('button', { name: 'Add to my cards' }).click();
  await expect(page.getByText('All of these are already in My cards.')).toBeVisible();

  await page.goto('./#/review');
  await expect(page.getByText(/of your own cards are ready/)).toBeVisible();
  // Nothing else is due, so they are today's review.
  const today = page.getByRole('region', { name: "Today's review" });
  await expect(today).toContainText(/of your own cards are ready/);
  await expect(today.getByRole('link', { name: 'Study them' })).toHaveAttribute('href', '#/my-cards/study');

  const saved = await page.evaluate(async () => {
    const open = indexedDB.open('course-app');
    const db = await new Promise<IDBDatabase>((resolve) => (open.onsuccess = () => resolve(open.result)));
    const get = db.transaction('kv').objectStore('kv').get('ownCards');
    return new Promise<unknown[]>((resolve) => (get.onsuccess = () => resolve(get.result as unknown[])));
  });
  expect(saved.length).toBeGreaterThan(1);
  const backup = { kind: 'course-app-backup', schemaVersion: 2, courses: [], ownCards: saved };
  await page.goto('./#/my-cards');
  await page.getByTestId('own-deck').click();
  page.on('dialog', (d) => void d.accept());
  await openMore(page);
  await page.getByRole('button', { name: 'Delete deck' }).click();
  await expect(page.getByText('Deck Networking basics deleted.')).toBeVisible();
  await page.goto('./#/import');
  await page.getByLabel('Or paste it here').fill(JSON.stringify(backup));
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('main').getByText('Backup restored.')).toBeVisible();
  await page.goto('./#/my-cards');
  await expect(page.getByTestId('own-deck')).toContainText(`${saved.length} cards`);
});

test('Home says how many own cards wait today', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').first().setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Networking basics”.')).toBeVisible();
  await page.goto('./#/my-cards');
  await addCard(page, 'der Hund', 'the dog');
  await page.goto('./#/home');
  await page.reload();
  await expect(page.getByText('1 of your own cards is ready.')).toBeVisible();
  await page.getByRole('link', { name: 'Study them' }).click();
  await expect(page).toHaveURL(/#\/my-cards\/study$/);
});

test('type the answer, ask from the back, and keep both choices', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/my-cards');
  await addCard(page, 'der Leiter', 'conductor');
  await page.goto('./#/my-cards/study');
  await page.getByLabel('Type the answer').check();
  const answer = page.getByRole('textbox', { name: 'Your answer' });
  await answer.fill('conducter');
  await answer.press('Enter');
  await expect(page.getByText('Almost, check the spelling.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Barely/ })).toBeFocused();
  expect(await noSideways(page)).toBe(true);
  // Missed on purpose: the card comes back with an empty field.
  await page.getByRole('button', { name: /^Not yet/ }).click();
  await expect(answer).toHaveValue('');
  await page.getByLabel('Ask from the back').check();
  await expect(page.locator('.flashcard')).toContainText('conductor');

  await page.reload();
  await expect(page.getByText('No cards left for today.')).toBeVisible();
  await page.getByRole('button', { name: 'Go through all cards' }).click();
  await expect(page.locator('.flashcard')).toContainText('conductor');
  await answer.fill('Der Leiter');
  await answer.press('Enter');
  await expect(page.getByText('Right.', { exact: false })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('1 of 1 cards known', { exact: false })).toBeVisible();
});
