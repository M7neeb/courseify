import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// In the home-screen app a swipe in from the left edge goes back a page.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

/** Pretends to run as the app added to the home screen. */
async function asHomeScreenApp(page: Page) {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q.includes('display-mode: standalone') ? ({ ...real(q), matches: true, media: q } as MediaQueryList) : real(q));
  });
}

// Chromium's own overscroll gesture can also go back in these tests, so the checks look at
// whether the page followed the finger, which only our swipe does.
async function watchPageMoves(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { pageMoved: boolean }).pageMoved = false;
    new MutationObserver(() => {
      const app = document.querySelector<HTMLElement>('.cf-app');
      if (app?.style.translate) (window as unknown as { pageMoved: boolean }).pageMoved = true;
    }).observe(document, { attributes: true, attributeFilter: ['style'], subtree: true });
  });
}
const pageMoved = (page: Page) => page.evaluate(() => (window as unknown as { pageMoved: boolean }).pageMoved);

async function swipe(page: Page, from: number, to: number, ms: number) {
  const cdp = await page.context().newCDPSession(page);
  const y = 400;
  const steps = 8;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
  for (let i = 1; i <= steps; i++) {
    await page.waitForTimeout(ms / steps);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + ((to - from) * i) / steps, y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function openUnit(page: Page) {
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await page.getByRole('button', { name: 'Circuits', exact: true }).first().click();
  await expect(page.locator('.cf-unit-title')).toBeVisible();
}

test.describe('swipe back', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch only');

  test('a long swipe from the edge goes back; a short slow one does not', async ({ page }) => {
    await asHomeScreenApp(page);
    await watchPageMoves(page);
    await importCourse(page);
    await openUnit(page);

    await swipe(page, 5, 60, 600);
    expect(await pageMoved(page)).toBe(true);
    await page.waitForTimeout(300);
    await expect(page).toHaveURL(/#\/unit\//);
    await expect(page.locator('.cf-app')).toHaveCSS('translate', 'none');

    await swipe(page, 5, 260, 300);
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
    // The page is back in place, not left pushed aside.
    await expect.poll(() => page.locator('.cf-app').evaluate((el) => el.getAnimations().length)).toBe(0);
    await expect(page.locator('.cf-app')).toHaveCSS('translate', 'none');
  });

  test('in the browser the edge swipe is left to Safari', async ({ page }) => {
    await watchPageMoves(page);
    await importCourse(page);
    await openUnit(page);
    await swipe(page, 5, 260, 300);
    await page.waitForTimeout(400);
    expect(await pageMoved(page)).toBe(false);
  });

  test('a swipe that starts away from the edge does nothing', async ({ page }) => {
    await asHomeScreenApp(page);
    await watchPageMoves(page);
    await importCourse(page);
    await openUnit(page);
    await swipe(page, 120, 380, 300);
    await page.waitForTimeout(400);
    expect(await pageMoved(page)).toBe(false);
  });
});
