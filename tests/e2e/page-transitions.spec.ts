import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Page changes run in a view transition: forward into a course, back out of it. With reduced
// motion they do not, and a course title never carries a duplicate transition name.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

async function importCourse(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
}

async function spyTransitions(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { transitions: string[] }).transitions = seen;
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((cb: () => void) => {
      seen.push(document.documentElement.dataset.nav ?? '');
      return start(cb);
    }) as typeof document.startViewTransition;
  });
}
const transitions = (page: Page) => page.evaluate(() => (window as unknown as { transitions: string[] }).transitions);

test('into a course slides forward, back home slides back, and nothing errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /view-transition|transition name/i.test(m.text())) errors.push(m.text()); });
  await spyTransitions(page);
  await importCourse(page);
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  const before = (await transitions(page)).length;

  await page.getByRole('button', { name: 'Circuits', exact: true }).first().click();
  await expect(page.locator('.cf-unit-title')).toBeVisible();
  await page.locator('.cf-breadcrumb a[href="#/home"]').click();
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();

  const seen = (await transitions(page)).slice(before);
  expect(seen.slice(0, 3)).toEqual(['forward', 'back', 'same']);
  // The attribute is cleared once the change is over.
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.nav ?? null)).toBeNull();
  expect(errors).toEqual([]);
});

test('with reduced motion the page just changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await spyTransitions(page);
  await importCourse(page);
  await page.goto('./#/home');
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  expect(await transitions(page)).toEqual([]);
});

test('a tap while the new page is still sliding in is not lost', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { name: 'New question kinds' })).toBeVisible();
  // Slow the transition right down so the tap surely lands in the middle of it.
  await page.addStyleTag({ content: '::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 4s !important; }' });
  await page.getByRole('button', { name: 'Circuits', exact: true }).first().click();
  const link = page.locator('.cf-breadcrumb a[href="#/home"]');
  await expect(link).toBeAttached();
  // The new page is in the document a frame or two before the browser starts the slide, so wait
  // for the slide itself; a single look straight after the link appeared could land in that gap.
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().some((a) => String((a.effect as KeyframeEffect | null)?.pseudoElement ?? '').startsWith('::view-transition'))))
    .toBe(true);
  const box = (await link.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/#\/home$/);
});
