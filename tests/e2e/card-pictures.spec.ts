import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Pictures on the learner's own cards, and cards that ask for covered spots of a picture.

/** A drawn plan with two words on it, as a photo would come in. */
async function plan(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 500;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, 800, 500);
    pen.fillStyle = '#123';
    pen.font = '40px sans-serif';
    pen.fillText('Router', 100, 120);
    pen.fillText('Switch', 500, 400);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1]!, 'base64');
}
const asFile = (buffer: Buffer) => ({ name: 'plan.png', mimeType: 'image/png', buffer });

/** Pulls a box open, in parts of the picture. */
async function pull(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const sheet = page.getByTestId('covers-sheet');
  await sheet.scrollIntoViewIfNeeded();
  // While a page fades in, a press lands on the fade and not on the picture.
  await expect.poll(() => sheet.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
  })).toBe(true);
  const r = (await sheet.boundingBox())!;
  await page.mouse.move(r.x + r.width * x0, r.y + r.height * y0);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * ((x0 + x1) / 2), r.y + r.height * ((y0 + y1) / 2));
  await page.mouse.move(r.x + r.width * x1, r.y + r.height * y1);
  await page.mouse.up();
}

async function twoSpots(page: Page) {
  await page.goto('./#/my-cards');
  await page.getByRole('button', { name: 'From a picture' }).click();
  await page.locator('.cf-add-cards > div:not([hidden]) input[type="file"]').setInputFiles(asFile(await plan(page)));
  await expect(page.getByTestId('covers-sheet').locator('img')).toBeVisible();
  await pull(page, 0.1, 0.12, 0.32, 0.28);
  await page.getByLabel('What is under box 1?').fill('Router');
  await pull(page, 0.6, 0.68, 0.82, 0.84);
  await page.getByLabel('What is under box 2?').fill('Switch');
  await page.getByLabel('Heading (optional)').fill('Home network');
  await page.locator('.cf-add-cards').getByLabel('Deck').last().fill('Networks');
  await page.getByRole('button', { name: 'Make 2 cards' }).click();
  await expect(page.getByText('2 cards added to Networks', { exact: false }).or(page.getByRole('link', { name: /Networks/ })).first()).toBeVisible();
}

test('a picture with two covered spots makes two cards that are asked, learned and kept', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await twoSpots(page);
  await page.goto('./#/my-cards/study/Networks');
  await page.reload();
  const card = page.locator('.flashcard');
  await expect(card.getByText('Home network')).toBeVisible();
  await expect(card.locator('.cf-spot')).toHaveCount(2);
  await expect(card.locator('.cf-spot.asked')).toHaveText('?');
  await expect(card.getByRole('img', { name: /covered spot [12] of 2/ })).toBeVisible();
  await expect(card).not.toContainText(/Router|Switch/);
  await card.click();
  await expect(card).toContainText(/Router|Switch/);
  await expect(card.locator('.cf-spot.open')).toHaveCount(1);

  // Asking from the back makes no sense for a covered spot: it stays a question from the picture.
  await page.getByLabel('Ask from the back').check();
  await expect(card.locator('.cf-spot.asked')).toHaveText('?');

  await page.goto('./#/my-cards/learn/Networks');
  await expect(page.getByText('What is covered?')).toBeVisible();
  await page.getByLabel('Your answer').fill('nonsense');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.cf-word-asked .cf-spot.open')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('spots are changed later: what was learned stays, a deleted picture comes back with Undo', async ({ page }) => {
  await twoSpots(page);
  await page.goto('./#/my-cards/deck/Networks');
  const row = page.getByTestId('own-card');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('2 covered spots');
  await row.getByRole('button', { name: 'Change the spots' }).click();
  await expect(page.getByLabel('What is under box 1?')).toHaveValue('Router');
  await page.getByRole('button', { name: 'Delete box 1' }).click();
  await expect(page.getByLabel('What is under box 1?')).toHaveValue('Switch');
  // A box without a finger: insert it, move it with the arrows.
  await page.getByRole('button', { name: 'Insert a box' }).click();
  const box = page.getByRole('button', { name: /^Box 2/ });
  await expect(box).toBeFocused();
  const left = () => box.evaluate((el) => Number.parseFloat(el.style.left));
  const before = await left();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await left()).toBe(before + 2);
  await page.getByLabel('What is under box 2?').fill('Modem');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row).toContainText('2 covered spots');
  await page.reload();
  await row.getByRole('button', { name: 'Change the spots' }).click();
  await expect(page.getByLabel('What is under box 1?')).toHaveValue('Switch');
  await expect(page.getByLabel('What is under box 2?')).toHaveValue('Modem');
  await page.getByRole('button', { name: 'Cancel' }).click();

  await row.getByRole('button', { name: 'Delete all cards of this picture' }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row).toContainText('2 covered spots');
});

test('a card with a picture on the front: made, shown, changed, and in the backup file with its picture', async ({ page, browser }) => {
  await page.goto('./#/my-cards');
  const add = page.getByRole('button', { name: 'Add card' });
  await page.getByLabel('Back', { exact: true }).fill('A home network');
  await expect(add).toBeDisabled();
  await page.locator('.cf-side input[type="file"]').first().setInputFiles(asFile(await plan(page)));
  await expect(page.getByRole('button', { name: 'Remove the picture: Front' })).toBeVisible();
  await page.locator('.cf-add-cards').getByLabel('Deck').first().fill('Plans');
  await add.click();
  await expect(page.getByRole('button', { name: 'Remove the picture: Front' })).toHaveCount(0);
  await page.goto('./#/my-cards/deck/Plans');
  await expect(page.getByTestId('own-card').locator('img')).toBeVisible();

  await page.goto('./#/settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /backup/i }).first().click()]);
  const file = readFileSync(await download.path(), 'utf8');
  const ids = Object.keys((JSON.parse(file) as { photos: Record<string, string> }).photos);
  expect(ids).toHaveLength(1);

  // On a device that has never seen it.
  const other = await (await browser.newContext()).newPage();
  other.on('dialog', (dialog) => void dialog.accept());
  await other.goto(new URL('./#/import', page.url()).href);
  await other.locator('input[type="file"]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await other.getByRole('button', { name: 'Restore backup' }).click();
  await other.goto(new URL('./#/my-cards/deck/Plans', page.url()).href);
  await expect(other.getByTestId('own-card').locator('img')).toBeVisible();
  await other.getByRole('button', { name: /Edit/ }).click();
  await other.getByRole('button', { name: 'Remove the picture: Front' }).click();
  await expect(other.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await other.getByLabel('Front', { exact: true }).last().fill('What is this?');
  await other.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(other.getByTestId('own-card')).toContainText('What is this?');
  await expect(other.getByTestId('own-card').locator('img')).toHaveCount(0);
  await other.context().close();
});

test('a photo of a note becomes cards in the deck of its subject', async ({ page }) => {
  await page.goto('./#/notes');
  const picture = await plan(page);
  await page.getByRole('button', { name: 'Add a photo' }).first().waitFor();
  await page.locator('main input[type="file"]').first().setInputFiles(asFile(picture));
  await page.getByRole('textbox', { name: 'New note' }).fill('The network from the board');
  await page.getByRole('combobox', { name: 'Subject' }).fill('IT/Networks');
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.getByRole('button', { name: 'Open photo 1' }).click();
  await page.getByRole('link', { name: 'Make cards of it' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cards from a picture');
  await expect(page.getByTestId('covers-sheet').locator('img')).toBeVisible();
  await expect(page.getByLabel('Deck')).toHaveValue('IT/Networks');
  await pull(page, 0.1, 0.12, 0.32, 0.28);
  await page.getByLabel('What is under box 1?').fill('Router');
  await page.getByRole('button', { name: 'Make 1 card' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('IT/Networks');
  await expect(page.getByTestId('own-card')).toContainText('1 covered spot');
});

test('on a phone one finger draws, a tap does nothing, and two fingers move the page', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await page.goto('./#/my-cards');
  await page.getByRole('button', { name: 'From a picture' }).click();
  await page.locator('.cf-add-cards > div:not([hidden]) input[type="file"]').setInputFiles(asFile(await plan(page)));
  const sheet = page.getByTestId('covers-sheet');
  await sheet.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  const r = (await sheet.boundingBox())!;
  const at = (x: number, y: number) => ({ x: Math.round(r.x + r.width * x), y: Math.round(r.y + r.height * y) });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ ...p, id })) });
  const boxes = sheet.locator('[data-box]');

  await touch('touchStart', [at(0.5, 0.5)]);
  await touch('touchEnd', []);
  await expect(boxes).toHaveCount(0);

  const top = await page.evaluate(() => window.scrollY);
  await touch('touchStart', [at(0.1, 0.15)]);
  await touch('touchMove', [at(0.2, 0.4)]);
  await touch('touchMove', [at(0.4, 0.6)]);
  await touch('touchEnd', []);
  await expect(boxes).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(top);

  await touch('touchStart', [at(0.5, 0.5)]);
  await touch('touchStart', [at(0.5, 0.5), at(0.7, 0.5)]);
  for (let i = 1; i <= 4; i++) await touch('touchMove', [{ x: at(0.5, 0.5).x, y: at(0.5, 0.5).y + i * 15 }, { x: at(0.7, 0.5).x, y: at(0.7, 0.5).y + i * 15 }]);
  await touch('touchEnd', []);
  await expect(boxes).toHaveCount(1);
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(top - 30);
});
