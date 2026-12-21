import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));

async function importSample(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Networking basics”.')).toBeVisible();
}

test('My notes gathers notes and saved lessons, searches them, and forgets removed ones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/notes');
  await expect(page.getByText('No notes yet.')).toBeVisible();
  await importSample(page);

  await page.goto('./#/course/networking-basics/m1-l1');
  await page.getByRole('button', { name: 'Save lesson' }).click();
  await expect(page.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');
  const note = page.getByLabel('Notes for this lesson');
  await note.fill('MAC first, then IP\nask about ARP');
  await note.blur();
  await page.getByRole('link', { name: 'See all your notes' }).click();

  const entry = page.getByTestId('note-entry');
  await expect(entry).toHaveCount(1);
  await expect(entry).toContainText('ask about ARP');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByPlaceholder('Search your notes').fill('router');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await page.getByPlaceholder('Search your notes').fill('arp mac');
  await expect(entry).toHaveCount(1);

  await page.reload();
  await expect(entry).toContainText('MAC first');
  await page.getByRole('button', { name: /^Remove .* saved lessons$/ }).click();
  await page.getByRole('button', { name: 'Saved lessons', exact: true }).click();
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await page.getByRole('button', { name: 'Written', exact: true }).click();
  await entry.getByRole('link').click();
  await expect(page.getByLabel('Notes for this lesson')).toHaveValue(/ARP/);
  await expect(page.getByRole('button', { name: 'Save lesson' })).toBeVisible();
});
