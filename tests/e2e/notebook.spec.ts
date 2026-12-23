import { expect, test, type Locator, type Page } from '@playwright/test';

// The notebooks: writing a page block by block, reading it, being quizzed on it, and keeping it.

const blocks = (page: Page) => page.getByTestId('block');
const bar = (page: Page) => page.getByRole('toolbar');
const field = (block: Locator) => block.locator('[data-field="text"]');
const saved = (page: Page) => expect(page.locator('.cf-page-saved')).toHaveText('Saved');

async function start(page: Page, subject = 'Physics') {
  await page.goto('./#/notebook');
  await page.getByLabel(/Subject|Another subject/).fill(subject);
  await page.getByRole('button', { name: 'Start the notebook' }).click();
  await expect(page.getByLabel('Title of the page')).toBeFocused();
}

test('write a page: headings, a list that ends with an empty line, terms, a formula, a table', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await page.keyboard.type('Forces');
  await page.keyboard.press('Enter');
  await page.keyboard.type('# Newton');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- first');
  await page.keyboard.press('Enter');
  await page.keyboard.type('second');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Plain text');
  const kinds = () => blocks(page).evaluateAll((els) => els.map((e) => e.className.split(' ')[1]));
  expect(await kinds()).toEqual(['h', 'li', 'li', 'p']);

  await page.keyboard.press('Enter');
  await bar(page).getByRole('button', { name: 'Term' }).click();
  await page.keyboard.type('Inertia');
  await page.keyboard.press('Enter');
  await page.keyboard.type('A body keeps its speed');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Weight');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Force of gravity');
  await bar(page).getByRole('button', { name: 'Formula', exact: true }).click();
  await page.keyboard.type('F = m * a');
  await bar(page).getByRole('button', { name: 'Table', exact: true }).click();
  await page.keyboard.type('Quantity | Unit');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Force | N');
  expect(await kinds()).toEqual(['h', 'li', 'li', 'p', 'term', 'term', 'formula', 'table']);
  // The formula is drawn once the cursor has left it, and can be opened again.
  await expect(page.getByRole('button', { name: 'Change the formula: F = m * a' }).locator('.katex')).toBeVisible();
  await page.getByRole('button', { name: 'Change the formula: F = m * a' }).click();
  await expect(field(blocks(page).nth(6))).toBeFocused();
  await expect(blocks(page).nth(7).locator('th')).toHaveText(['Quantity', 'Unit']);
  await saved(page);

  await page.reload();
  await expect(page.getByLabel('Title of the page')).toHaveValue('Forces');
  expect(await kinds()).toEqual(['h', 'li', 'li', 'p', 'term', 'term', 'formula', 'table']);

  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Forces', level: 1 })).toBeVisible();
  await expect(page.locator('.cf-read li')).toHaveText(['first', 'second']);
  await expect(page.locator('.cf-read td')).toHaveText(['Force', 'N']);
  await page.getByRole('button', { name: 'Quiz me' }).click();
  await expect(page.getByText('A body keeps its speed')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Uncover' })).toHaveCount(3);
  await page.getByRole('button', { name: 'Uncover' }).first().click();
  await expect(page.getByText('A body keeps its speed')).toBeVisible();

  await page.getByRole('button', { name: 'Learn 2 terms as cards' }).click();
  await expect(page.getByText('2 cards in the deck “Physics”.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('Enter splits a line, Backspace joins it, blocks move and come back after deleting', async ({ page }) => {
  await start(page);
  await page.keyboard.type('T');
  await page.keyboard.press('Enter');
  await page.keyboard.type('onetwo');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  const texts = () => blocks(page).locator('[data-field="text"]').evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));
  await expect.poll(texts).toEqual(['one', 'two']);
  await page.keyboard.press('Backspace');
  await expect.poll(texts).toEqual(['onetwo']);
  await page.keyboard.type('+');
  await expect.poll(texts).toEqual(['one+two']);

  await page.getByRole('button', { name: 'Go on writing' }).click();
  await page.keyboard.type('last');
  await bar(page).getByRole('button', { name: 'Move up' }).click();
  await expect.poll(texts).toEqual(['last', 'one+two']);
  await bar(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(texts).toEqual(['one+two']);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(texts).toEqual(['last', 'one+two']);
  await saved(page);
  await page.reload();
  await expect.poll(texts).toEqual(['last', 'one+two']);
});

test('pasted text keeps its headings, lists and tables', async ({ page }) => {
  await start(page);
  await page.keyboard.press('Enter');
  await field(blocks(page).first()).evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/plain', '# Topic\n\nSome words\n- a\n- b\nU\tI\n1\t2');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(blocks(page)).toHaveCount(5);
  expect(await blocks(page).evaluateAll((els) => els.map((e) => e.className.split(' ')[1]))).toEqual(['h', 'p', 'li', 'li', 'table']);
});

test('leaving at once keeps what was typed; a page without a word is not kept; deleting can be undone', async ({ page }) => {
  await start(page);
  await page.keyboard.type('Typed and gone');
  // No waiting for the save.
  await page.getByRole('link', { name: 'Physics', exact: true }).click();
  await expect(page.getByTestId('page-row')).toHaveText(/Typed and gone/);
  await page.getByRole('button', { name: 'New page' }).click();
  await expect(page.getByLabel('Title of the page')).toBeFocused();
  await page.getByRole('link', { name: 'Physics', exact: true }).click();
  await expect(page.getByTestId('page-row')).toHaveCount(1);
  await page.goto('./#/notebook');
  await expect(page.getByTestId('notebook')).toHaveText(/Physics\s*1 page, today/);

  await page.getByTestId('notebook').click();
  await page.getByTestId('page-row').getByRole('link').click();
  await page.getByRole('button', { name: 'Delete the page' }).click();
  await expect(page.getByText('No page in this notebook yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('page-row')).toHaveText(/Typed and gone/);
  await page.reload();
  await expect(page.getByTestId('page-row')).toHaveText(/Typed and gone/);
});

test('a summary for a test starts with its topics, is found from the test plan and by the search', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const at = '2027-01-01T10:00:00.000Z';
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put([{ id: 't', kind: 'test', subject: 'History', text: 'Exam 2', due: '2027-01-20', topics: [{ id: 'a', name: 'Weimar', hard: 2, known: 0 }, { id: 'b', name: 'Inflation 1923', hard: 2, known: 0 }], createdAt: at, changedAt: at }], 'tasks');
      tx.objectStore('kv').put([{ id: 'n', subject: 'History', text: 'Know the dates', date: '2027-01-11', createdAt: at, changedAt: at }], 'subjectNotes');
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.goto('./#/homework/plan/t');
  await page.reload();
  await page.getByRole('region', { name: 'My summary' }).getByRole('button', { name: 'Start a summary' }).click();
  await expect(page.getByLabel('Title of the page')).toHaveValue('Summary: Exam 2');
  await expect(page.locator('.cf-block-row.h textarea')).toHaveCount(2);
  await expect(field(blocks(page).first())).toHaveValue('Weimar');
  await field(blocks(page).nth(1)).fill('Hyperinflation wiped out savings');
  await saved(page);
  await page.goto('./#/homework/plan/t');
  await expect(page.getByRole('region', { name: 'My summary' }).getByTestId('page-row')).toHaveText(/Summary: Exam 2/);

  await page.goto('./#/subjects/geschichte');
  await expect(page.getByTestId('page-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'New page' }).click();
  await page.getByRole('button', { name: 'Put in my note from school' }).click();
  await expect(field(blocks(page).first())).toHaveValue(/Know the dates$/);
  await saved(page);

  const search = page.getByRole('searchbox').first();
  if (await search.isVisible()) {
    await search.fill('savings');
    await page.locator('.kh-results').getByRole('button', { name: /Summary: Exam 2/ }).click();
    await expect(page.getByLabel('Title of the page')).toHaveValue('Summary: Exam 2');
  }
});

test('a sync that brings lines from another device adds them while the page is open', async ({ page }) => {
  await start(page);
  await page.keyboard.type('Shared');
  await page.keyboard.press('Enter');
  await page.keyboard.type('from here');
  await saved(page);
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const store = open.result.transaction('kv', 'readwrite').objectStore('kv');
      const get = store.get('pages');
      get.onsuccess = () => {
        const [one] = get.result;
        const later = new Date(Date.now() + 60_000);
        store.put([{ ...one, blocks: [...one.blocks, { id: 'other', kind: 'p', text: 'from there', at: later.getTime() }], changedAt: later.toISOString() }], 'pages').onsuccess = () => {
          open.result.close();
          window.dispatchEvent(new CustomEvent('courseify:synced'));
          done();
        };
      };
    };
  }));
  await expect(blocks(page)).toHaveCount(2);
  // Typing on here must not throw the other device's line away.
  await field(blocks(page).first()).press('End');
  await page.keyboard.type(', and more');
  await saved(page);
  await page.reload();
  await expect(blocks(page)).toHaveCount(2);
  expect(await blocks(page).locator('[data-field="text"]').evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value))).toEqual(['from here, and more', 'from there']);
});

test('a photo of the board goes into the page with a caption, and stays', async ({ page }) => {
  await start(page);
  await page.keyboard.type('Board');
  await page.keyboard.press('Enter');
  await page.keyboard.type('before');
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 200 });
    canvas.getContext('2d')!.fillRect(10, 10, 100, 100);
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await bar(page).locator('input[type="file"]').setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('.cf-block-photo img')).toBeVisible();
  await page.getByLabel('Caption').fill('The circuit');
  await saved(page);
  await page.reload();
  await expect(page.locator('.cf-block-photo img')).toBeVisible();
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.locator('figcaption')).toHaveText('The circuit');
  await page.getByRole('button', { name: 'Write', exact: true }).click();
  await page.getByRole('button', { name: 'Remove photo 1' }).click();
  await expect(blocks(page)).toHaveCount(1);
});
