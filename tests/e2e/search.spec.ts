import { test, expect, type Page } from '@playwright/test';

/** The header box on a computer, the one in the menu on a phone. */
async function searchFor(page: Page, isMobile: boolean, text: string) {
  if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click();
  const box = page.locator(isMobile ? '#menu-search' : '#header-search');
  await box.fill(text);
  return box;
}

test('the search opens pages, drills and own cards', async ({ page, isMobile }) => {
  await page.goto('./#/my-cards');
  await page.getByLabel('Front', { exact: true }).fill('der Leiter');
  await page.getByLabel('Back', { exact: true }).fill('conductor');
  await page.getByLabel('Deck', { exact: true }).first().fill('Elektro');
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.getByTestId('own-deck')).toHaveCount(1);

  // With no course that matches, Enter opens the page itself.
  const box = await searchFor(page, isMobile, 'resistor');
  await expect(page.getByRole('button', { name: 'Resistor colours Drills' })).toBeVisible();
  await box.press('Enter');
  await expect(page).toHaveURL(/#\/drills\/resistor$/);
  await expect(page.getByRole('heading', { name: 'Resistor colours' })).toBeVisible();

  await searchFor(page, isMobile, 'conductor');
  await page.getByRole('button', { name: 'der Leiter Elektro' }).click();
  await expect(page).toHaveURL(/#\/my-cards\/deck\/Elektro$/);
  await expect(page.getByText('der Leiter').first()).toBeVisible();

  await searchFor(page, isMobile, 'blocky');
  await expect(page.getByRole('button', { name: 'Blocky Games' })).toHaveCount(isMobile ? 0 : 1);
});
