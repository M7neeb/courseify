import { expect, test, type Page } from '@playwright/test';

const at = '2027-01-01T10:00:00.000Z';
const dir = 'tests/fixtures/sheets/';
async function start(page: Page) {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(
    (records) =>
      new Promise<void>((done) => {
        const open = indexedDB.open('course-app');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          for (const [key, value] of Object.entries(records)) tx.objectStore('kv').put(value, key);
          tx.oncomplete = () => (open.result.close(), done());
        };
      }),
    { tasks: [{ id: 't1', kind: 'test', subject: 'Electronics', text: 'Test 2', due: '2027-01-22', createdAt: at, changedAt: at }, { id: 't2', kind: 'test', subject: 'English', text: 'Test', due: '2027-01-25', createdAt: at, changedAt: at }] }
  );
  await page.goto('./#/homework/topics/t1');
  await page.reload();
  await expect(sheets(page)).toBeVisible();
}
const sheets = (page: Page) => page.getByTestId('sheets');
const pick = (page: Page, ...files: string[]) => sheets(page).locator('input[type="file"]').setInputFiles(files.map((f) => dir + f));
const topic = (page: Page, name: string) => page.getByTestId('scope-topic').filter({ has: page.getByRole('checkbox', { name, exact: true }) });

test('a PDF, a Word file and slides are read on the device; their topics can be learned and go into a course', async ({ page }) => {
  const sent: string[] = [];
  await start(page);
  page.on('request', (r) => r.method() !== 'GET' && sent.push(r.url()));
  await pick(page, 'AB_4_Kondensator.pdf', 'Subnetting.docx', 'Folien.pptx');
  await expect(sheets(page).locator('.cf-sheets-list > li')).toHaveCount(3);
  await expect(page.getByText('3 files read.')).toBeVisible();
  await expect(sheets(page).locator('.cf-sheets-list > li').first()).toContainText('3 pages');
  for (const name of ['Kondensator', 'Laden und Entladen', 'Zeitkonstante', 'Subnetting', 'Broadcast-Adresse', 'OSI-Modell']) await expect(topic(page, name).getByRole('checkbox')).toBeChecked();
  // The form at the top, "Aufgabe 1" and "Merke" are no topics.
  await expect(page.getByTestId('scope-topic').filter({ hasText: /Klasse|Aufgabe|Merke/ })).toHaveCount(0);
  await topic(page, 'Zeitkonstante').locator('summary').click();
  await expect(topic(page, 'Zeitkonstante')).toContainText('AB_4_Kondensator.pdf: die Zeitkonstante berechnen');
  await sheets(page).locator('summary').first().click();
  await expect(sheets(page)).toContainText('Ein Kondensator speichert elektrische Ladung.');

  // Read once is enough, and another test does not get them.
  await page.reload();
  await expect(topic(page, 'Zeitkonstante')).toBeVisible();
  await page.goto('./#/homework/topics/t2');
  await expect(sheets(page)).toBeVisible();
  await expect(page.getByTestId('scope-topic')).toHaveCount(0);

  await page.goto('./#/homework/topics/t1');
  await page.getByRole('button', { name: 'Make a course from it' }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('course-app:create') ?? '{}').material ?? '')).toContain('=== AB_4_Kondensator.pdf ===\n[p. 1]');
  expect(sent).toEqual([]);
});

test('files that cannot be read say why, the others are read all the same; pasted text works instead', async ({ page }) => {
  await start(page);
  await pick(page, 'scan.pdf', 'locked.pdf', 'old.doc', 'Subnetting.docx');
  const failed = sheets(page).getByRole('alert').getByRole('listitem');
  await expect(failed).toHaveCount(3);
  await expect(failed.nth(0)).toContainText('scan.pdf This is a picture without text');
  await expect(failed.nth(1)).toContainText('protected with a password');
  await expect(failed.nth(2)).toContainText('old Office format');
  await expect(sheets(page).locator('.cf-sheets-list > li')).toHaveCount(1);
  await sheets(page).locator('input[type="file"]').setInputFiles([{ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 and then nothing') }, { name: 'data.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3]) }, { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.from(' ') }]);
  await expect(failed).toHaveText([/broken\.pdf The file is damaged/, /data\.bin Courseify cannot read/, /empty\.txt There is no text/]);

  await sheets(page).getByText('Paste text instead of a file').click();
  await page.getByLabel('Text from the worksheet').fill('Transistor\nEin Transistor verstärkt Ströme.\n\nLernziele:\n- Basisstrom berechnen');
  await page.getByRole('button', { name: 'Read the text' }).click();
  await expect(topic(page, 'Transistor')).toBeVisible();
  await expect(topic(page, 'Basisstrom')).toBeVisible();
  await expect(failed).toHaveCount(0);
  await sheets(page).getByRole('button', { name: 'Remove Pasted text' }).click();
  await expect(topic(page, 'Basisstrom')).toHaveCount(0);
});

test('the same file picked again takes the place of the old one, and it fits the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page);
  await pick(page, 'AB_4_Kondensator.pdf');
  await expect(sheets(page).locator('.cf-sheets-list > li')).toHaveCount(1);
  await pick(page, 'AB_4_Kondensator.pdf');
  await expect(sheets(page).getByRole('status')).toHaveText('');
  await expect(sheets(page).locator('.cf-sheets-list > li')).toHaveCount(1);
  for (const s of await page.locator('.cf-finds summary').all()) await s.click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('without a connection the first PDF says what is missing, a Word file is read', async ({ page, context }) => {
  await start(page);
  await context.setOffline(true);
  await pick(page, 'AB_4_Kondensator.pdf', 'Subnetting.docx');
  await expect(sheets(page).getByRole('alert')).toContainText('Go online for a moment');
  await expect(topic(page, 'Subnetting')).toBeVisible();
});
