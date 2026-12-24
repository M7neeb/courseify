import { expect, test, type Page } from '@playwright/test';

const sheet = (page: Page) => page.getByTestId('sheet-items');
const text = async (page: Page) => (await sheet(page).innerText()).replace(/\s+/g, ' ');

test('a worksheet: pick what is on it, new numbers on demand, solutions kept out of sight', async ({ page }) => {
  await page.goto('./#/drills');
  await page.getByRole('link', { name: 'Print a worksheet' }).click();
  await expect(page.getByRole('heading', { name: 'Worksheet', level: 1 })).toBeVisible();
  await expect(sheet(page).getByRole('listitem')).toHaveCount(10);
  await expect(page).toHaveURL(/#\/drills\/sheet\.maths\.1\.10\.[A-Z0-9]{4}$/);

  await page.getByLabel('Topic').selectOption('physics');
  await page.getByRole('button', { name: 'Hard' }).click();
  await page.getByRole('button', { name: '6', exact: true }).click();
  await expect(sheet(page).getByRole('listitem')).toHaveCount(6);
  await expect(page).toHaveURL(/#\/drills\/sheet\.physics\.3\.6\./);
  const before = await text(page);
  await page.getByRole('button', { name: 'New problems' }).click();
  await expect.poll(() => text(page)).not.toBe(before);

  // Only what is ticked, and at least one kind stays.
  await page.getByText('What is on it').click();
  for (const box of (await page.getByRole('group', { name: 'What is on it' }).getByRole('checkbox').all()).slice(1)) await box.uncheck();
  await expect(page.getByRole('group', { name: 'What is on it' }).getByRole('checkbox').first()).toBeDisabled();
  await expect(sheet(page).getByText('Convert:')).toHaveCount(6);

  await expect(page.getByRole('heading', { name: 'Solutions' })).toBeHidden();
  await page.getByRole('button', { name: 'Look at the solutions' }).click();
  await expect(page.getByRole('heading', { name: 'Solutions' })).toBeVisible();
  await expect(page.getByTestId('sheet-solutions').getByRole('listitem')).toHaveCount(6);
  await expect(page.locator('.katex-error')).toHaveCount(0);
});

test('the link brings back the same sheet, also after changes and for somebody else', async ({ page, browser }) => {
  await page.goto('./#/drills/sheet.business.2.16.K3F9.vat_interest');
  const first = await text(page);
  await expect(sheet(page).getByRole('listitem')).toHaveCount(16);
  await page.getByRole('button', { name: 'New problems' }).click();
  await expect.poll(() => text(page)).not.toBe(first);
  // One step back leads out of the worksheet, not through every change.
  const other = await (await browser.newContext()).newPage();
  await other.goto('http://localhost:4173/#/drills/sheet.business.2.16.K3F9.vat_interest');
  await expect.poll(() => text(other)).toBe(first);
  await other.context().close();
});

test('on paper: only the sheet, the solutions from a new page, and no empty page at the end', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The browser prints the same from both.');
  await page.goto('./#/drills/sheet.maths.3.16.K3F9');
  await expect(sheet(page).getByRole('listitem')).toHaveCount(16);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Print', exact: true })).toBeHidden();
  await expect(page.locator('.cf-header')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Solutions' })).toBeVisible();
  expect(await page.locator('.cf-worksheet-page.solutions').evaluate((el) => getComputedStyle(el).breakBefore)).toBe('page');
  // Nothing follows the last solution: room below it would come out as an empty sheet.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - (document.querySelector('.cf-worksheet-page.solutions')!.getBoundingClientRect().bottom + scrollY))).toBeLessThan(8);
  await page.emulateMedia({ media: 'screen' });
  await page.getByLabel('Print the solutions too').uncheck();
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('heading', { name: 'Solutions' })).toBeHidden();
});

test('sentences and verbs on a German page, and a drill leads to its own sheet', async ({ page }) => {
  await page.goto('./#/drills/vat');
  await page.getByRole('link', { name: 'As a worksheet' }).click();
  await expect(sheet(page).getByText(/VAT/)).toHaveCount(10);
  await page.getByLabel('Topic').selectOption('languages');
  await expect(sheet(page).getByText('Set the commas where they are missing').first()).toBeVisible();
  await expect(sheet(page).getByText('Simple past and past participle').first()).toBeVisible();
  await expect(page.getByLabel('Squares to work in')).toHaveCount(0);
});

test('it fits the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const topic of ['numbers', 'nets', 'electric', 'physics', 'business', 'maths', 'languages']) {
    await page.goto(`./#/drills/sheet.${topic}.3.24.K3F9`);
    await page.reload();
    await expect(sheet(page).getByRole('listitem')).toHaveCount(24);
    await page.getByRole('button', { name: 'Look at the solutions' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), topic).toBeLessThanOrEqual(320);
  }
});
