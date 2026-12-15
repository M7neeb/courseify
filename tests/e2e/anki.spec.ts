import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

// Anki decks in and out. The decks in fixtures/anki were exported by Anki itself, one in the old
// format and one in the format Anki 2.1.50 and later writes.

const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/anki/${name}`, import.meta.url));

for (const name of ['old-format.apkg', 'new-format.apkg']) {
  test(`an Anki deck becomes a course (${name})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('./#/import');
    await page.locator('input[type="file"]').setInputFiles(fixture(name));
    await expect(page.getByRole('heading', { name: 'A list of 6 terms' })).toBeVisible();
    await expect(page.getByLabel('Course name')).toHaveValue('Elektrotechnik: Grundlagen');
    await expect(page.getByTestId('anki-left-out')).toContainText('1 cloze cards');
    await expect(page.getByRole('cell', { name: 'Einheit des elektrischen Widerstands' })).toBeVisible();
    await page.getByRole('button', { name: 'Make the course' }).click();
    await expect(page.getByText('from 6 terms').first()).toBeVisible();
    await page.goto('./#/library');
    await expect(page.getByRole('main').getByRole('heading', { name: 'Elektrotechnik: Grundlagen' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('a file that is not an Anki deck says how to export one', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'broken.apkg', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') });
  await expect(page.getByText('could not be read as an Anki deck')).toBeVisible();
});

test('a course is saved as an Anki deck that opens again', async ({ page }) => {
  const course = {
    schemaVersion: 2,
    id: 'tokens',
    title: 'Tokens',
    modules: [{ id: 'm', title: 'M', lessons: [{ id: 'l', title: 'L', blocks: [{ id: 'f', type: 'flashcards', cards: [{ front: 'Ohm', back: 'Resistance' }, { front: 'Volt', back: 'Voltage' }, { front: 'Watt', back: 'Power' }, { front: 'Ampere', back: 'Current' }] }] }] }]
  };
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/settings/tokens');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as Anki deck' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('tokens.apkg');
  const bytes = readFileSync((await file.path())!);
  await expect(page.getByText('The Anki deck was downloaded.')).toBeVisible();

  // Read it straight back in.
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'tokens.apkg', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.getByRole('heading', { name: 'A list of 4 terms' })).toBeVisible();
  await expect(page.getByLabel('Course name')).toHaveValue('Tokens');
});
