import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));

async function importSample(page: Page) {
  await page.goto('./#/import');
  await expect(page.getByRole('heading', { name: 'Import', level: 1 })).toBeVisible();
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

test('notes from school know the lesson that is on, are searched together and narrowed down by subject', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 9, 40));
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const at = '2027-01-01T10:00:00.000Z';
      const hour = (id: string, start: string, end: string, subject: string) => ({ id, day: 2, start, end, subject, room: '', createdAt: at, changedAt: at });
      const tx = open.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put([hour('a', '07:30', '09:00', 'Maths'), hour('b', '09:20', '10:50', 'English'), hour('c', '11:10', '12:40', 'History')], 'timetable');
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.goto('./#/notes');
  await page.reload();
  const subject = page.getByRole('combobox', { name: 'Subject' });
  // The form is one line until it is used.
  await expect(subject).toHaveCount(0);
  await page.getByLabel('New note').click();
  await expect(subject).toHaveValue('English');
  await page.getByLabel('New note').fill('Learn page 12');
  await page.getByRole('button', { name: 'Save note' }).click();
  await page.getByLabel('New note').fill('Bring the triangle');
  await page.getByRole('button', { name: 'Maths', exact: true }).click();
  await expect(subject).toHaveValue('Maths');
  await page.getByRole('button', { name: 'Save note' }).click();
  const notes = page.getByTestId('subject-note');
  await expect(notes).toHaveCount(2);
  await page.reload();
  await page.getByRole('group', { name: 'Notes by subject' }).getByRole('button', { name: /English/ }).click();
  await expect(notes).toHaveText([/Learn page 12/]);
  await page.getByRole('group', { name: 'Notes by subject' }).getByRole('button', { name: /All/ }).click();
  await page.getByPlaceholder('Search your notes').fill('triangle maths');
  await expect(notes).toHaveText([/Bring the triangle/]);
  await page.getByPlaceholder('Search your notes').fill('nothing like it');
  await expect(page.getByText('No note from school matches.')).toBeVisible();
});
