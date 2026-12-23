import { expect, test, type Page } from '@playwright/test';

// The formula collection: look up, calculate with units, and keep.

const result = (page: Page) => page.getByTestId('formula-result');
const shown = async (page: Page) => (await result(page).locator('.katex-html').allInnerTexts()).map((x) => x.replace(/\s+/g, ''));

test('type what is given in any unit and read the result with its steps', async ({ page }) => {
  await page.goto('./#/formulas/ohm');
  await expect(page.getByRole('heading', { name: "Ohm's law", level: 1 })).toBeVisible();
  await expect(page.getByText('Fill in what is given')).toBeVisible();
  await page.getByRole('group', { name: 'Find' }).getByRole('button', { name: 'current' }).click();
  await page.getByRole('textbox', { name: 'voltage' }).fill('12');
  await page.getByRole('textbox', { name: 'resistance' }).fill('4.7');
  await page.getByLabel('Unit for resistance').selectOption('kΩ');
  expect(await shown(page)).toEqual(['I=2.5532mA']);
  const way = page.locator('.cf-formula-way');
  await expect(way.locator('li')).toHaveCount(4);
  await expect(way).toContainText('Rearrange the formula');
  expect((await way.locator('.katex-html').allInnerTexts()).map((x) => x.replace(/\s+/g, ''))).toContain('R=4.7kΩ=4700Ω');

  // Asking for another one puts the result into the fields, and the way back gives the first number.
  await page.getByRole('group', { name: 'Find' }).getByRole('button', { name: 'voltage' }).click();
  await expect(page.getByRole('textbox', { name: 'current' })).toHaveValue('2.55319');
  await expect(page.getByLabel('Unit for current')).toHaveValue('mA');
  expect((await shown(page))[0]).toMatch(/^U=12V$/);

  // Away and back: what was typed is still there.
  await page.getByRole('link', { name: 'All formulas' }).click();
  await page.goBack();
  await expect(page.getByRole('textbox', { name: 'current' })).toHaveValue('2.55319');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('two solutions, no solution, and something that is no number', async ({ page }) => {
  await page.goto('./#/formulas/pq');
  const p = page.getByRole('textbox', { name: 'number in front of x' });
  const q = page.getByRole('textbox', { name: 'number without x' });
  // The number keys of a phone have no minus.
  await expect(p).toHaveAttribute('inputmode', 'text');
  await p.fill('-5');
  await q.fill('6');
  expect(await shown(page)).toEqual(['x1​=3', 'x2​=2'].map((x) => x.replace(/\u200b/g, '')).map((x) => expect.stringMatching(new RegExp(x.replace('=', '\\u200b?=')))));
  await q.fill('20');
  await expect(page.getByText('There is no result for these values.')).toBeVisible();
  await q.fill('six');
  await expect(page.getByText('That is not a number.')).toBeVisible();
  await expect(q).toHaveAttribute('aria-invalid', 'true');
  await expect(result(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Empty the fields' }).click();
  await expect(p).toHaveValue('');
});

test('star a formula, find one by a word, learn a shelf as cards', async ({ page }) => {
  await page.goto('./#/formulas');
  await expect(page.getByRole('heading', { name: 'Formulas', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: "Star Ohm's law" }).click();
  await expect(page.getByRole('region', { name: 'Starred' }).getByRole('link')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('region', { name: 'Starred' }).getByRole('link', { name: /Ohm's law/ })).toBeVisible();

  await page.getByPlaceholder('Find a formula').fill('voltage drop');
  await expect(page.locator('.cf-formula-row')).toHaveCount(3);
  await page.getByPlaceholder('Find a formula').fill('zzzz');
  await expect(page.getByText('No formula fits that.')).toBeVisible();
  await page.getByPlaceholder('Find a formula').fill('');

  await page.getByRole('button', { name: 'Business', exact: true }).click();
  const rows = await page.locator('.cf-formula-row').count();
  expect(rows).toBeGreaterThan(10);
  await page.getByRole('button', { name: 'Learn as cards' }).click();
  await expect(page.getByText(`${rows} cards in the deck “Formulas: Business”.`)).toBeVisible();
  await page.getByRole('button', { name: 'Learn as cards' }).click();
  await expect(page.getByText('You have these cards already.')).toBeVisible();
  // The shelf is still open after a look at one of its formulas.
  await page.locator('.cf-formula-row a').first().click();
  await page.getByRole('link', { name: 'All formulas' }).click();
  await expect(page.getByRole('button', { name: 'Business', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('./#/my-cards');
  await expect(page.getByTestId('own-deck')).toContainText('Formulas: Business');
});

test('a test leads to the formulas it needs, and so does the search', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const at = '2027-01-01T10:00:00.000Z';
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put([{ id: 't', kind: 'test', subject: 'Mathe', text: 'Quadratische Funktionen', due: '2027-01-20', topics: [{ id: 'a', name: 'Scheitelpunkt', hard: 2, known: 0 }], createdAt: at, changedAt: at }], 'tasks');
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.goto('./#/homework/plan/t');
  await page.reload();
  await page.getByText(/^\d formulas for this test$/).click();
  await expect(page.getByRole('link', { name: /pq formula/ })).toBeVisible();
  await page.goto('./#/formulas');
  await expect(page.getByRole('heading', { name: /^For your test: Mathe/ })).toBeVisible();
  await page.getByRole('link', { name: /Vertex form/ }).first().click();
  await expect(page).toHaveURL(/#\/formulas\/vertex-form$/);
  await page.goto('./#/formulas/nothing');
  await expect(page.getByText('There is no such formula.')).toBeVisible();
});
