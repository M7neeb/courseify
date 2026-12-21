import { test, expect, type Page } from '@playwright/test';

// The speed test and the personality questionnaire.

const narrow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('speed: practice says right or wrong, a run is scored and the best one is kept', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as { __iqFast: boolean }).__iqFast = true));
  await page.goto('./#/tests');
  await page.getByTestId('speed-card').getByRole('link').click();
  await page.getByRole('link', { name: 'Start the test' }).click();
  await page.getByRole('button', { name: 'Practise four rows' }).click();
  const row = page.getByTestId('speed-row');
  for (let n = 0; n < 4; n++) {
    const hit = (await row.getAttribute('data-hit')) === 'true';
    // The second one is answered wrong on purpose.
    await page.getByRole('button', { name: hit === (n !== 1) ? 'Yes' : 'No', exact: true }).click();
    await expect(page.getByTestId('speed-verdict')).toContainText(n === 1 ? 'Not quite' : 'Right.');
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('speed-left')).toContainText('seconds left');
  for (let n = 0; n < 5; n++) await page.keyboard.press((await row.getAttribute('data-hit')) === 'true' ? 'ArrowRight' : 'ArrowLeft');
  await page.keyboard.press((await row.getAttribute('data-hit')) === 'true' ? 'ArrowLeft' : 'ArrowRight');
  await expect(page).toHaveURL(/#\/tests\/speed\/result\//, { timeout: 10_000 });
  await expect(page.getByTestId('speed-score')).toHaveText('4');
  await expect(page.getByText('5 right, 1 wrong')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('speed-score')).toHaveText('4');

  // A second run without answers leaves the best one standing.
  await page.getByRole('link', { name: 'Take the test again' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('speed-score')).toHaveText('0', { timeout: 10_000 });
  await expect(page.getByText(/Your best: 4 points/)).toBeVisible();
  await page.goto('./#/tests');
  await expect(page.getByTestId('speed-card')).toContainText('Your best: 4 points');
});

test('speed: leaving the app during a run throws it away', async ({ page }) => {
  await page.goto('./#/tests/speed/run');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('speed-row')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('heading', { name: 'This run was interrupted' })).toBeVisible();
  await page.goto('./#/tests/speed');
  await expect(page.getByRole('heading', { name: 'Your runs' })).toHaveCount(0);
});

/** How many answers of the open questionnaire are in the database. */
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('iq');
          get.onsuccess = () => done(get.result.personality[0].answers.filter((a: number | null) => a !== null).length);
          get.onerror = () => fail(get.error);
        };
      })
  );

async function answerPage(page: Page, value: number) {
  const sets = page.locator('fieldset.cf-big5');
  await expect(sets).toHaveCount(10);
  for (let i = 0; i < 10; i++) await sets.nth(i).getByRole('radio').nth(value - 1).check();
}

test('personality: gaps are pointed out, answers survive a reload, the result adds up', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/tests');
  await page.getByTestId('personality-card').getByRole('link').click();
  expect(await narrow(page)).toBe(true);
  await page.getByRole('link', { name: 'Start the test' }).click();
  await page.locator('fieldset.cf-big5').first().getByRole('radio').nth(3).check();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('alert')).toContainText('still need an answer');
  await expect(page.locator('fieldset.cf-big5.open')).toHaveCount(9);
  await answerPage(page, 4);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByTestId('big5-page')).toHaveText('Page 2 of 5');
  await page.locator('fieldset.cf-big5').first().getByRole('radio').nth(1).check();
  await expect.poll(() => saved(page)).toBe(11);
  await page.reload();
  await expect(page.getByTestId('big5-page')).toHaveText('Page 2 of 5');
  await expect(page.locator('fieldset.cf-big5').first().getByRole('radio').nth(1)).toBeChecked();
  await page.getByRole('button', { name: 'Page before' }).click();
  await expect(page.locator('fieldset.cf-big5').nth(9).getByRole('radio').nth(3)).toBeChecked();
  await page.getByRole('button', { name: 'Next page' }).click();
  for (let p = 2; p <= 5; p++) {
    await expect(page.getByTestId('big5-page')).toHaveText(`Page ${p} of 5`);
    await answerPage(page, 4);
    await page.getByRole('button', { name: p < 5 ? 'Next page' : 'See your result' }).click();
  }
  await expect(page).toHaveURL(/#\/tests\/personality\/result\//);
  // All fours: a trait with k of 10 statements reversed averages (4 * (10 - k) + 2 * k) / 10.
  await expect(page.getByTestId('big5-trait')).toHaveText([/Extraversion.*3\.0 of 5/, /Agreeableness.*3\.2 of 5/, /Conscientiousness.*3\.2 of 5/, /Emotional stability.*2\.4 of 5/, /Openness.*3\.4 of 5/]);
  await expect(page.getByText(/almost every statement the same answer/)).toBeVisible();
  expect(await narrow(page)).toBe(true);
  await page.goto('./#/tests');
  await page.getByTestId('personality-card').getByRole('link', { name: /Your result from/ }).click();
  await expect(page.getByTestId('big5-trait')).toHaveCount(5);
});
