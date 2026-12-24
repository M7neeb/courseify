import { expect, test, type Page } from '@playwright/test';

const at = '2027-01-01T10:00:00.000Z';
async function start(page: Page, tasks: object[]) {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(
    (tasks) =>
      new Promise<void>((done) => {
        const open = indexedDB.open('course-app');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(tasks, 'tasks');
          tx.oncomplete = () => (open.result.close(), done());
        };
      }),
    tasks.map((x, i) => ({ id: `t${i + 1}`, kind: 'test', due: '2027-01-22', createdAt: at, changedAt: at, ...x }))
  );
  await page.goto('./#/homework/plan/t1');
  await page.reload();
}
const box = (page: Page) => page.getByTestId('test-material');

test('the plan of a German test leads to the deck and the drill, and to learning once the deck is taken', async ({ page }) => {
  await start(page, [{ subject: 'German', text: 'Stilmittel' }]);
  await expect(box(page).getByRole('link')).toHaveCount(1);
  // A topic that is added brings its drill and a worksheet.
  await page.getByLabel('Add a topic').fill('Kommasetzung');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(box(page).getByRole('link', { name: /^Set the commas/ })).toBeVisible();
  await box(page).getByRole('link', { name: /^Worksheet/ }).click();
  await expect(page).toHaveURL(/#\/drills\/sheet\.languages\.2\.10\.[A-Z0-9]{4}\.commas$/);
  await expect(page.getByTestId('sheet-items').getByRole('listitem')).toHaveCount(10);

  await page.goto('./#/homework/plan/t1');
  await box(page).getByRole('link', { name: /Rhetorical devices/ }).click();
  await page.getByRole('button', { name: 'Add to my cards' }).click();
  await page.goto('./#/homework/plan/t1');
  await box(page).getByRole('link', { name: /Rhetorical devices.*In your cards/ }).click();
  await expect(page).toHaveURL(/#\/my-cards\/learn\//);
});

test('a test with nothing that fits shows no such part', async ({ page }) => {
  await start(page, [{ subject: 'History', text: 'Weimar Republic' }]);
  await expect(page.getByRole('heading', { name: 'History: Weimar Republic' })).toBeVisible();
  await expect(box(page)).toHaveCount(0);
});

test('the page of a subject leads to its decks', async ({ page }) => {
  await start(page, [{ subject: 'German', text: 'Stilmittel' }]);
  await page.goto('./#/subjects');
  await page.getByRole('main').getByRole('link', { name: /German/ }).first().click();
  await page.getByRole('link', { name: 'Ready-made decks' }).click();
  await expect(page.getByRole('main').locator('.cf-mycards-decks li')).toHaveCount(3);
  await page.getByRole('link', { name: 'All ready-made decks' }).click();
  await expect(page.getByRole('main').locator('.cf-mycards-decks li')).toHaveCount(18);
});
