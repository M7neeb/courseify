import type { Page } from '@playwright/test';

/**
 * Games now ask once about the leaderboard; tests about something else answer "Not now".
 *
 * The answer is given inside the page the moment the sheet appears. A Playwright locator handler
 * only runs before clicks, so a sheet that opened late on a busy machine took the keys a test
 * typed next (it focuses its name field) and the game never saw them.
 */
export async function skipLeaderboardQuestion(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const answer = () => {
      const no = document.querySelector<HTMLButtonElement>('.cf-join .cf-join-actions button[type="button"]');
      if (no && !no.disabled) no.click();
    };
    new MutationObserver(answer).observe(document, { childList: true, subtree: true });
  });
}
