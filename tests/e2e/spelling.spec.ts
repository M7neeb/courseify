import { expect, test, type Page } from '@playwright/test';
import { splitCommas } from '../../src/core/commas.ts';
import { spellingTasks, withoutCapitals } from '../../src/core/spelling.ts';

// The German drills: commas, capital letters and words that sound alike.

const line = async (page: Page) => (await page.locator('.cf-commas-line').innerText()).replace(/\s+/g, ' ').trim();
const word = (page: Page, i: number) => page.locator('.cf-commas-line > *').nth(i);

test('commas: a wrong sentence shows the rule and comes back, a right one counts', async ({ page }) => {
  await page.goto('./#/drills');
  await page.getByRole('main').getByRole('link', { name: /Set the commas/ }).click();
  const tasks = spellingTasks('commas', 1);
  const current = async () => {
    const shown = await line(page);
    return tasks.find((x) => splitCommas(x.text).words.join(' ') === shown)!;
  };
  // Set a comma after the first word: wrong in every sentence.
  const first = await current();
  await word(page, 0).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByRole('main').getByText(first.why)).toBeVisible();
  await expect(page.locator('.cf-commas-line')).toHaveText(new RegExp(first.text.replace(/[.?]/g, '\\$&')));
  let back = false;
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Next problem' }).click();
    const task = await current();
    back = task.id === first.id;
    for (const at of splitCommas(task.text).after) await word(page, at).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(page.locator('.cf-spelling')).toHaveAttribute('data-state', 'right');
  }
  expect(back).toBe(true);
  await expect(page.getByRole('main').getByText('4 solved')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('main').getByText('4 solved')).toBeVisible();
});

test('capital letters and word pairs, on the phone without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/drills/capitals');
  await page.getByRole('button', { name: 'Hard' }).click();
  const shown = await line(page);
  const task = spellingTasks('capitals', 3).find((x) => withoutCapitals(x.text).words.join(' ') === shown)!;
  expect(task, shown).toBeTruthy();
  for (const at of withoutCapitals(task.text).capital) await word(page, at).click();
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.locator('.cf-spelling')).toHaveAttribute('data-state', 'right');

  await page.goto('./#/drills/wordpairs');
  const [before] = (await page.getByTestId('gap').innerText()).split(/\s{2,}/);
  const pair = spellingTasks('wordpairs', 1).find((x) => x.text.split('___')[0]!.trim() === before!.trim() || x.text.startsWith(before!.trim()))!;
  const words = page.getByRole('group', { name: 'Which word fits?' }).getByRole('button');
  await expect(words).toHaveCount(2);
  expect(pair).toBeTruthy();
  await words.first().click();
  await expect(words.first()).toBeDisabled();
  await expect(page.locator('.cf-spelling')).toHaveAttribute('data-state', /right|wrong/);
  await expect(page.getByRole('button', { name: 'Next problem' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});
