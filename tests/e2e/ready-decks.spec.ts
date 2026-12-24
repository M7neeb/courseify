import { expect, test } from '@playwright/test';
import { READY } from '../../src/core/readyIndex.ts';

test('a ready-made deck is looked at, taken once, learned, and is still there after a restart', async ({ page }) => {
  await page.goto('./#/my-cards');
  await page.getByRole('link', { name: 'See the ready-made decks' }).click();
  await expect(page.getByRole('heading', { name: 'Ready-made decks', level: 1 })).toBeVisible();
  await expect(page.getByRole('main').locator('.cf-mycards-decks li')).toHaveCount(READY.length);
  await page.getByRole('link', { name: /^Describing charts/ }).click();
  await expect(page.getByRole('heading', { name: 'English: Describing charts' })).toBeVisible();
  await expect(page.getByText('Kreisdiagramm, Tortendiagramm')).toBeVisible();
  await page.getByRole('button', { name: 'Add to my cards' }).click();
  await expect(page).toHaveURL(/#\/my-cards\/deck\/English%3A%20Describing%20charts$/);
  await expect(page.getByText('28 cards added.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Dictation/ })).toBeVisible();

  await page.reload();
  await page.goto('./#/my-cards/ready');
  await expect(page.getByRole('link', { name: /^Describing charts/ })).toContainText('Already in your cards');
  await page.getByRole('link', { name: /^Describing charts/ }).click();
  await expect(page.getByRole('button', { name: 'Add to my cards' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open the deck' }).click();
  await expect(page.getByRole('heading', { name: 'English: Describing charts' })).toBeVisible();
});

test('rhetorical devices show the explanation and ask for the word, never the other way round', async ({ page }) => {
  await page.goto('./#/my-cards/ready/devices');
  await expect(page.getByText('Only the term is asked for, not the explanation.')).toBeVisible();
  await page.getByRole('button', { name: 'Add to my cards' }).click();
  await page.getByRole('link', { name: /^Learn until it sticks/ }).click();
  // Choices are terms, not sentences.
  for (const option of await page.getByRole('main').locator('.option').allInnerTexts()) expect(option.trim().split(/\s+/).length).toBeLessThanOrEqual(4);
  await page.goto('./#/my-cards/test/German%3A%20Rhetorical%20devices');
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(page.getByRole('main').getByText(/^(Alliteration|Metapher|Ironie|Klimax)$/)).toHaveCount(0);
});

test('an unknown deck says so, and the pages fit the smallest phone', async ({ page }) => {
  await page.goto('./#/my-cards/ready/nothing');
  await expect(page.getByRole('heading', { name: 'There is no such deck.' })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  for (const id of ['', ...READY.map((r) => r.id)]) {
    await page.goto(`./#/my-cards/ready/${id}`);
    await expect(page.getByRole('main').locator('.cf-ready-cards li, .cf-mycards-decks li').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(320);
  }
});

test('the search finds a deck', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The search box is in the header of a computer.');
  await page.goto('./#/home');
  await page.keyboard.press('/');
  const box = page.locator('#header-search');
  await box.fill('false friends');
  await expect(page.getByText('English: False friends').first()).toBeVisible();
});

test('going to another page while a deck is being saved is not undone', async ({ page }) => {
  await page.goto('./#/my-cards/ready/devices');
  await expect(page.getByRole('button', { name: 'Add to my cards' })).toBeVisible();
  await page.evaluate(() => {
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Add to my cards'))!.click();
    location.hash = '#/drills';
  });
  await expect(page.getByText('28 cards added.')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/#\/drills$/);
  await page.goto('./#/my-cards');
  await expect(page.getByRole('main').getByText('German: Rhetorical devices')).toBeVisible();
});
