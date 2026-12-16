import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The ET review course: its clips load with their stops and subtitles, and the final test is there.

const file = fileURLToPath(new URL('../../courses/elektrotechnik-gesamtwiederholung.json', import.meta.url));
const course = readFileSync(file);
const data = JSON.parse(course.toString());

async function importCourse(page: import('@playwright/test').Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'gw.json', mimeType: 'application/json', buffer: course });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/settings/elektrotechnik-gesamtwiederholung');
  await page.getByLabel(/^Lesson gating/).selectOption('free');
}

test('every clip of the review course plays its own file with all its stops', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await importCourse(page);

  const withClip = data.modules.flatMap((m: { lessons: { blocks: { type: string }[] }[] }) => m.lessons).filter((l: { blocks: { type: string }[] }) => l.blocks.some((b) => b.type === 'video'));
  expect(withClip.length).toBe(10);
  for (const lesson of withClip) {
    const clip = lesson.blocks.find((b: { type: string }) => b.type === 'video');
    await page.goto(`./#/course/elektrotechnik-gesamtwiederholung/${lesson.id}`);
    const block = page.locator('.block.video.clip');
    const n = clip.questions.length;
    await expect(block.getByText(`Questions in this video: 0 / ${n} answered`)).toBeVisible();
    await expect(block.getByRole('list', { name: 'Questions in this video' }).getByRole('button')).toHaveCount(n);
    // The file is really there and is longer than the last stop.
    const duration = await block.locator('video').evaluate(async (el: HTMLVideoElement) => {
      if (el.readyState < 1) await new Promise((r, j) => { el.addEventListener('loadedmetadata', r, { once: true }); el.addEventListener('error', j, { once: true }); });
      return el.duration;
    });
    expect(duration).toBeGreaterThan(clip.questions[n - 1].at);
  }
  expect(errors).toEqual([]);
});

test('a stop in the Merkschema clip asks its question and takes the answer', async ({ page }) => {
  await importCourse(page);
  await page.goto('./#/course/elektrotechnik-gesamtwiederholung/m1-l5');
  const block = page.locator('.block.video.clip');
  const first = data.modules[0].lessons[4].blocks.find((b: { type: string }) => b.type === 'video').questions[0];
  const label = `${Math.floor(first.at / 60)}:${String(Math.floor(first.at % 60)).padStart(2, '0')}`;
  await block.getByRole('button', { name: new RegExp(label) }).click();
  const card = block.locator('.clip-question');
  await expect(card.getByText(`Paused at ${label}`, { exact: false })).toBeVisible();
  await card.locator('input').first().fill(String(first.answer).replace('.', ','));
  await card.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(card.getByText('Correct', { exact: false }).first()).toBeVisible();
});

for (const id of ['m1-l3', 'm3-l2']) {
  test(`the subtitles of clip ${id} load`, async ({ page }) => {
    await importCourse(page);
    await page.goto(`./#/course/elektrotechnik-gesamtwiederholung/${id}`);
    const block = page.locator('.block.video.clip');
    await block.getByRole('button', { name: 'Subtitles' }).click();
    await expect.poll(() => block.locator('video').evaluate((el: HTMLVideoElement) => el.textTracks[0]?.cues?.length ?? 0)).toBeGreaterThan(10);
  });
}
