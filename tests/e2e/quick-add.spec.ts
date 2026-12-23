import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.getByRole('button', { name: 'New entry', exact: true }).click();
  await expect(sheet(page)).toBeVisible();
};
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Write it down' });
const line = (page: Page) => sheet(page).getByLabel('What is it?');

test.beforeEach(async ({ page }) => {
  // A Tuesday.
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('one line becomes homework, a test and a date, each where it belongs', async ({ page }) => {
  await open(page);
  await expect(line(page)).toBeFocused();
  await line(page).fill('Page 43 no. 2 by Friday');
  await expect(sheet(page).getByRole('button', { name: 'Homework', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet(page).getByLabel('Due')).toHaveValue('2027-01-15');
  await sheet(page).getByLabel('Subject').fill('Maths');
  await sheet(page).getByRole('button', { name: 'Add homework' }).click();
  await expect(sheet(page)).toHaveCount(0);

  // The subject is known now. Enter saves.
  await open(page);
  await line(page).fill('maths test on 25.1. fractions');
  await expect(sheet(page).getByLabel('Subject')).toHaveValue('Maths');
  await line(page).press('Enter');
  await expect(sheet(page)).toHaveCount(0);
  await page.goto('./#/homework');
  await expect(page.getByTestId('task')).toHaveCount(2);
  await expect(page.getByTestId('task').first()).toContainText('Page 43 no. 2');
  await expect(page.getByTestId('task').last()).toContainText('Fractions');

  await open(page);
  await line(page).fill('Dentist tomorrow 15:30');
  await expect(sheet(page).getByLabel('From')).toHaveValue('15:30');
  await sheet(page).getByRole('button', { name: 'Add to calendar' }).click();
  await page.goto('./#/calendar/2027-01-13');
  await expect(page.getByRole('main').getByText('Dentist').first()).toBeVisible();
});

test('what was put right by hand stays, and Undo takes the entry back', async ({ page }) => {
  await open(page);
  await line(page).fill('Read chapter 3');
  await sheet(page).getByLabel('Due').fill('2027-01-20');
  await line(page).fill('Read chapter 3 and 4 by Friday');
  await expect(sheet(page).getByLabel('Due')).toHaveValue('2027-01-20');
  await sheet(page).getByRole('button', { name: 'Add homework' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.goto('./#/homework');
  await expect(page.getByTestId('task')).toHaveCount(0);
});

test('a photo makes a note, opens in full and is still there after a restart', async ({ page }) => {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1800;
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await open(page);
  await sheet(page).locator('input[type="file"]').setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(sheet(page).getByRole('button', { name: 'Note', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).getByLabel('Subject').fill('Physics');
  await sheet(page).getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Note saved')).toBeVisible();
  await page.goto('./#/notes');
  await page.reload();
  await page.getByRole('button', { name: 'Open photo 1' }).click();
  const big = page.getByRole('dialog', { name: 'Photo' });
  await expect(big).toBeVisible();
  // Kept small: no photo is longer than 1500 pixels.
  expect(await big.locator('img').evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1500, 1125]);
  await big.getByRole('button', { name: 'Close' }).click();
  await expect(big).toBeHidden();
});

test('saving waits for a photo that is still being made small', async ({ page }) => {
  await open(page);
  await line(page).fill('note: see the board');
  // Hold the picture back, as a slow phone would.
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise((done) => ((window as any).go = done));
      return decode.call(this);
    };
  });
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await sheet(page).locator('input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(sheet(page).getByRole('button', { name: 'Save note' })).toBeDisabled();
  await page.evaluate(() => (window as any).go());
  await expect(sheet(page).getByRole('button', { name: 'Save note' })).toBeEnabled();
  await expect(sheet(page).getByRole('button', { name: 'Open photo 1' })).toBeVisible();
});

test('"n" opens it, Escape closes it, and typing an n stays an n', async ({ page }) => {
  await page.keyboard.press('n');
  await expect(sheet(page)).toBeVisible();
  await line(page).pressSequentially('nn');
  await expect(line(page)).toHaveValue('nn');
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the bar at the top fits the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const boxes = await page.locator('.cf-header-inner :is(.cf-menu-btn, .cf-brand, .cf-quick-btn, .cf-ask-btn, .cf-user)').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => [Math.round(r.left), Math.round(r.right)] as const).sort((a, b) => a[0] - b[0]));
  expect(boxes).toHaveLength(5);
  for (const [i, box] of boxes.entries()) {
    expect(box[1]).toBeLessThanOrEqual(320);
    if (i > 0) expect(box[0], JSON.stringify(boxes)).toBeGreaterThanOrEqual(boxes[i - 1]![1] - 1);
  }
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
