import { test, expect } from '@playwright/test';

test('n-back: a perfect round gives 100 % and the best stays', async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/drills/nback');
  await page.getByRole('button', { name: 'Medium' }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  const board = page.getByTestId('nback');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // The button is on screen without scrolling, above the bar at the bottom.
  await expect(page.getByRole('button', { name: 'Same place' })).toBeInViewport({ ratio: 1 });
  const seen: string[] = [];
  await page.clock.runFor(1100);
  for (let i = 0; i < 22; i++) {
    await expect(board).toHaveAttribute('data-step', String(i));
    seen.push((await board.getAttribute('data-lit'))!);
    if (i >= 2 && seen[i] === seen[i - 2]) await page.getByRole('button', { name: 'Same place' }).click();
    await page.clock.runFor(2500);
  }
  await expect(page.getByText('6 of 6 found. Wrong taps: 0.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Your best at this level: 100 %')).toBeVisible();
  await page.goto('./#/drills');
  await expect(page.getByRole('link', { name: /Remember the square/ }).first()).toContainText('Rounds played: 1');
});

test('mental arithmetic: a right answer brings the next sum, a skipped one is shown at the end', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#/drills/sprint');
  await page.getByRole('button', { name: 'Start' }).click();
  const sum = page.getByTestId('sprint-sum');
  const answer = page.getByRole('textbox', { name: 'Your answer' });
  for (let i = 0; i < 3; i++) {
    const text = (await sum.textContent())!;
    const [a, op, b] = text.split(' ');
    const [x, y] = [Number(a), Number(b)];
    await answer.pressSequentially(String(op === '+' ? x + y : op === '−' ? x - y : op === '×' ? x * y : x / y));
    await expect(sum).not.toHaveText(text);
  }
  const skipped = (await sum.textContent())!;
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(answer).toBeFocused();
  await page.clock.runFor(61_000);
  await expect(page.getByText('3 right in a minute')).toBeVisible();
  await expect(page.getByText('Your best so far.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem')).toContainText([skipped]);
  await page.reload();
  await expect(page.getByText('Your best at this level: 3')).toBeVisible();
});
