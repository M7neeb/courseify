import type { Page } from '@playwright/test';

/** Games now ask once about the leaderboard; tests about something else answer "Not now". */
export async function skipLeaderboardQuestion(page: Page): Promise<void> {
  const sheet = page.getByRole('dialog', { name: 'Put your results on the leaderboard?' });
  await page.addLocatorHandler(sheet, async () => {
    await sheet.getByRole('button', { name: 'Not now' }).click();
  });
}
