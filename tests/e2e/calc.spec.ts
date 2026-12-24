import { expect, test, type Page } from '@playwright/test';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test('the pocket calculator works by tapping: result while typing, = keeps it, the next sum goes on with it', async ({ page }) => {
  await page.goto('./#/calc');
  const pad = page.getByRole('region', { name: 'Pocket calculator' });
  const line = pad.getByLabel('Sum', { exact: true });
  const result = page.getByTestId('pad-result');
  const tap = async (...names: string[]) => {
    for (const name of names) await pad.getByRole('button', { name, exact: true }).click();
  };
  await tap('7', 'Decimal point', '5', 'Times', '2', 'Plus', '1');
  await expect(line).toHaveValue('7.5·2+1');
  await expect(result).toHaveText('= 16');
  await tap('Equals', 'Divided by', '5');
  await expect(result).toHaveText('= 3.2');
  await tap('Equals');
  await expect(line).toHaveValue('16:5');
  // A number after = starts afresh. An open bracket is closed.
  await tap('Square root', '1', '6', 'Equals');
  await expect(line).toHaveValue('√(16)');
  await expect(result).toHaveText('= 4');
  await expect(pad.getByRole('listitem')).toHaveCount(3);

  // One tap takes away what one tap put in.
  await tap('Clear all', 'sin', '3', '0');
  await tap('Delete one sign', 'Delete one sign', 'Delete one sign');
  await expect(line).toHaveValue('');
  await tap('sin', '3', '0', ')');
  await expect(result).toHaveText('= 0.5');
  await tap('Radians');
  await expect(result).toHaveText('= -0.98803162409');
  await tap('Degrees', 'As a fraction or decimal');
  await expect(result.locator('.mfrac').first()).toBeVisible();
  await tap('As a fraction or decimal', 'Clear all', '1', 'Divided by', '0');
  await expect(result).toHaveText('= Cannot divide by 0');
  await tap('Clear all', '3', 'Plus', 'Equals');
  await expect(result).toHaveText('Something is still missing.');

  // An earlier sum can be taken again, and everything is still there after a look elsewhere.
  await pad.getByRole('button', { name: 'Take 16:5 again' }).click();
  await expect(result).toHaveText('= 3.2');
  await page.goto('./#/formulas');
  await page.goto('./#/calc');
  await expect(result).toHaveText('= 3.2');
  expect(await sideways(page)).toBe(false);
});

test('it can be typed on a keyboard, also in the middle of a sum', async ({ page }) => {
  await page.goto('./#/calc');
  const line = page.getByLabel('Sum', { exact: true });
  await line.fill('2*(3+4)^2/7');
  await expect(page.getByTestId('pad-result')).toHaveText('= 14');
  await line.press('Enter');
  await line.press('+');
  await line.press('6');
  await expect(page.getByTestId('pad-result')).toHaveText('= 20');
  await line.press('Home');
  await page.getByRole('button', { name: '1', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: 'Times', exact: true }).click();
  await expect(line).toHaveValue('10·Ans+6');
  await expect(page.getByTestId('pad-result')).toHaveText('= 146');
});

test('a tool shows the way while typing, says what is wrong, and puts it into a notebook', async ({ page }) => {
  await page.goto('./#/calc');
  await page.getByRole('link', { name: /Quadratic equation/ }).click();
  const result = page.getByTestId('tool-result');
  await expect(page.locator('.cf-tool-way li')).toHaveCount(6);
  await page.getByLabel('b', { exact: true }).fill('4');
  await expect(result).toContainText('No real solution');
  await page.getByLabel('c', { exact: true }).fill('x');
  await expect(page.getByText("That isn't a number.")).toBeVisible();
  await expect(page.getByLabel('c', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(result).toHaveCount(0);
  // The minus that the number keys of a phone lack.
  await page.getByLabel('c', { exact: true }).fill('5');
  await page.getByRole('button', { name: 'Change the sign' }).click();
  await expect(page.getByLabel('c', { exact: true })).toHaveValue('-5');
  await expect(result.locator('.katex-mathml').first()).toContainText('−5');
  await expect(page.locator('.cf-tool-graph .graph-curve')).toHaveCount(1);
  expect(await sideways(page)).toBe(false);

  // Typed values wait while another page is open.
  await page.goto('./#/calc');
  await page.goto('./#/calc/pq');
  await expect(page.getByLabel('c', { exact: true })).toHaveValue('-5');

  await page.getByRole('button', { name: 'Put it in my notebook' }).click();
  await expect(page).toHaveURL(/#\/notebook\/mathe/);
  await expect(page.getByLabel('Title')).toHaveValue('Quadratic equation');
  await expect(page.locator('.katex-error')).toHaveCount(0);
  await expect(page.locator('.katex-mathml').first()).toContainText('x2+4x−5=0');
  await page.reload();
  await expect(page.locator('.katex').first()).toBeVisible();
});

test('every tool opens, works in German and fits the smallest phone', async ({ page }) => {
  test.setTimeout(120_000); // 32 pages, one after the other
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/settings');
  await page.goto('./#/calc');
  await expect(page.locator('.cf-calc-tools a[href="#/calc/plot"]')).toBeVisible();
  const links = await page.locator('.cf-calc-tools a[href^="#/calc/"]').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  expect(links.length).toBe(32);
  for (const href of links) {
    await page.goto(`./${href}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (href !== '#/calc/plot') await expect(page.getByTestId('tool-result')).toBeVisible();
    expect(await sideways(page), href).toBe(false);
    // Nothing of a formula may hide behind the edge without a way to scroll there.
    const cut = await page.locator('.cf-tool-way .cf-math').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'auto').length);
    expect(cut, href).toBe(0);
    if (href === '#/calc/plot') continue;
    if (href === '#/calc/rings') continue;
    await page.getByRole('button', { name: 'Empty the fields' }).click();
    await expect(page.getByRole('status').first()).toBeVisible();
  }
  await page.goto('./#/calc/nothing');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('There is no such tool.');
  expect(errors).toEqual([]);
});

test('the plotter lists zeros, turning points and crossings, and follows the sliders', async ({ page }) => {
  await page.goto('./#/calc/plot');
  await page.getByLabel('f(x) =').fill('a*x^2 - 4');
  await page.getByLabel('g(x) =').fill('x + 2');
  const marks = page.getByTestId('plot-marks');
  await expect(marks).toContainText('(-2 | 0)');
  await expect(marks).toContainText('(0 | -4)');
  await expect(marks).toContainText('(3 | 5)');
  await page.getByRole('slider', { name: /a = 1/ }).fill('4');
  await expect(marks).toContainText('(-1 | 0)');
  // What was drawn is still there on the way back.
  await page.goto('./#/calc');
  await page.goto('./#/calc/plot');
  await expect(page.getByLabel('f(x) =')).toHaveValue('a*x^2 - 4');
});

test('the search finds a tool by what it is for', async ({ page, isMobile }) => {
  await page.goto('./#/home');
  if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.locator(isMobile ? '#menu-search' : '#header-search').fill('truth table');
  await page.getByRole('button', { name: /Truth table/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Truth table');
});

test('the list of tools is searched and sorted by subject, and the way back keeps the subject', async ({ page }) => {
  await page.goto('./#/calc');
  const main = page.getByRole('main');
  const search = main.getByLabel('Search the tools');
  await search.fill('half life');
  await expect(main.getByRole('link', { name: /Growth and decay/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /RAID/ })).toHaveCount(0);
  await search.fill('zzz');
  await expect(main.getByRole('status').filter({ hasText: 'no tool for that' })).toBeVisible();
  await search.fill('');
  await main.getByRole('button', { name: 'IT and networks' }).click();
  await expect(main.getByRole('link', { name: /Quadratic equation/ })).toHaveCount(0);
  await main.getByRole('link', { name: /RAID capacity/ }).click();
  await main.getByLabel('Level').selectOption('6');
  await main.getByLabel('Disks', { exact: true }).fill('3');
  await expect(main.getByText('RAID 6 needs at least 4 disks.')).toBeVisible();
  await main.getByLabel('Disks', { exact: true }).fill('6');
  await expect(main.getByText('16 TB', { exact: true }).first()).toBeVisible();
  await page.goBack();
  await expect(main.getByRole('button', { name: 'IT and networks' })).toHaveAttribute('aria-pressed', 'true');
});

test('a triangle is solved from three values and asks for exactly three', async ({ page }) => {
  await page.goto('./#/calc/triangle');
  const main = page.getByRole('main');
  await main.getByLabel('Side c').fill('6');
  await expect(main.getByText(/Exactly three values/)).toBeVisible();
  await main.getByLabel('Angle γ (°)').fill('');
  await main.getByLabel('Side a').fill('3');
  await main.getByLabel('Side b').fill('4');
  await main.getByLabel('Side c').fill('5');
  await expect(main.locator('.cf-tool-way')).toContainText('90');
  await expect(main.getByText(/Exactly three values/)).toHaveCount(0);
});
