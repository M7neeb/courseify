import { test, expect } from '@playwright/test';

// Blocky needs a keyboard and mouse: phones and tablets don't list it, and its link explains why.

test('phones do not get Blocky', async ({ page, isMobile }) => {
  await page.goto('#/games');
  await expect(page.getByTestId('card-five')).toBeVisible();
  if (!isMobile) {
    await expect(page.getByTestId('card-blocky')).toBeVisible();
    return;
  }
  await expect(page.getByTestId('card-blocky')).toHaveCount(0);
  await page.goto('#/games/blocky');
  await expect(page.getByTestId('blocky-desktop-only')).toContainText('Blocky is played on a computer');
  await expect(page.getByTestId('blocky-create')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to the games' }).click();
  await expect(page).toHaveURL(/#\/games$/);
});
