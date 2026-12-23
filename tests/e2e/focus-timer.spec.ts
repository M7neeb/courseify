import { test, expect } from '@playwright/test';

const MIN = 60_000;
const NOON = new Date('2026-12-22T12:00:00').getTime();

test('the focus timer goes on over pages and a closed app, and saves its minutes once', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.install({ time: NOON });
  await page.goto('./#/focus');
  await page.getByRole('button', { name: '25 min', exact: true }).click();
  await expect(page.getByTestId('focus-clock')).toHaveText('25:00');
  await page.clock.fastForward(5 * MIN);
  await expect(page.getByTestId('focus-clock')).toHaveText('20:00');

  await page.goto('./#/library');
  await expect(page.getByRole('link', { name: 'Focus timer, 20 minutes left' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // Closed for an hour: the timer ran out meanwhile.
  await page.goto('about:blank');
  await page.clock.setSystemTime(NOON + 65 * MIN);
  await page.goto('./#/focus');
  await expect(page.getByText('25 minutes saved.')).toBeVisible();
  await expect(page.getByTestId('focus-today')).toHaveText('25 min');
  await page.reload();
  await expect(page.getByTestId('focus-today')).toHaveText('25 min');
  await expect(page.locator('.cf-time-days li').last()).toContainText('Tuesday: 25 min');
});

test('a run stopped early counts from ten minutes on, and a break never does', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await page.goto('./#/focus');
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await page.clock.fastForward(4 * MIN);
  await page.getByRole('button', { name: 'Stop early' }).click();
  await expect(page.getByText("under 10 minutes, so it isn't counted")).toBeVisible();
  await expect(page.getByTestId('focus-today')).toHaveText('0 min');

  await page.getByRole('button', { name: '45 min', exact: true }).click();
  await page.clock.fastForward(12 * MIN);
  await page.getByRole('button', { name: 'Stop early' }).click();
  await expect(page.getByTestId('focus-today')).toHaveText('12 min');

  await page.getByRole('button', { name: '10 min', exact: true }).click();
  await page.goto('./#/library');
  // The timer page itself shows no message, so be off it first.
  await expect(page.getByRole('heading', { name: 'Your courses' })).toBeVisible();
  await page.clock.fastForward(10 * MIN + 1000);
  await expect(page.getByText('The break is over.')).toBeVisible();
  await page.goto('./#/focus');
  await expect(page.getByTestId('focus-today')).toHaveText('12 min');
});
