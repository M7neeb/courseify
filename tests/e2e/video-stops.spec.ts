import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A lesson clip that stops at set moments and asks a question; the answer counts and is kept.

const course = readFileSync(fileURLToPath(new URL('../../courses/elektrotechnik-leistung-leitungen.json', import.meta.url)));

async function openLesson(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'et.json', mimeType: 'application/json', buffer: course });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/settings/elektrotechnik-leistung-leitungen');
  await page.getByLabel(/^Lesson gating/).selectOption('free');
  await page.goto('./#/course/elektrotechnik-leistung-leitungen/m6-l5');
}

/** Starts the clip a little before `seconds`, muted so the browser lets it play on its own. */
async function playFrom(page: Page, seconds: number) {
  await page.locator('.block.video video').evaluate(async (el: HTMLVideoElement, at) => {
    el.muted = true;
    if (el.readyState < 1) await new Promise((r) => el.addEventListener('loadedmetadata', r, { once: true }));
    el.currentTime = at;
    await new Promise((r) => el.addEventListener('seeked', r, { once: true }));
    await el.play();
  }, seconds);
}

test('the clip pauses at a stop, the answer counts, and it plays on', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openLesson(page);

  const block = page.locator('.block.video.clip');
  const video = block.locator('video');
  await expect(block.getByText('Questions in this video: 0 / 4 answered')).toBeVisible();
  await expect(block.getByRole('list', { name: 'Questions in this video' }).getByRole('button')).toHaveCount(4);

  // Seeking past the first two stops does not stop the clip; playing into the third one does.
  await playFrom(page, 46);
  const card = block.locator('.clip-question');
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText('Paused at 0:48', { exact: false })).toBeVisible();
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(true);
  const stoppedAt = await video.evaluate((el: HTMLVideoElement) => el.currentTime);
  expect(stoppedAt).toBeGreaterThan(48.3);
  expect(stoppedAt).toBeLessThan(49.2);

  await card.locator('input').first().fill('30');
  await card.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(card.getByText('Correct', { exact: false }).first()).toBeVisible();
  await card.getByRole('button', { name: 'Continue the video' }).first().click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => !el.paused || el.ended)).toBe(true);
  await expect(block.getByText('Questions in this video: 1 / 4 answered')).toBeVisible();

  // The answer is saved: after a reload the stop is still marked as answered.
  await page.reload();
  await expect(page.locator('.block.video.clip').getByText('Questions in this video: 1 / 4 answered')).toBeVisible();
  await expect(page.locator('.clip-stop-btn.done')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a stop picked from the list opens its question at once', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openLesson(page);
  const block = page.locator('.block.video.clip');
  await block.getByRole('button', { name: /0:56/ }).click();
  const card = block.locator('.clip-question');
  await expect(card.getByText('Paused at 0:56', { exact: false })).toBeVisible();
  await expect(block.getByRole('button', { name: /0:56/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await block.locator('video').evaluate((el: HTMLVideoElement) => Math.round(el.currentTime))).toBe(56);
  expect(errors).toEqual([]);
});

test('the clip picks up where it was left, also after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openLesson(page);
  const video = page.locator('.block.video video');
  await playFrom(page, 20);
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(21);
  await video.evaluate((el: HTMLVideoElement) => {
    el.pause();
    el.currentTime = 22;
  });
  await page.waitForTimeout(300);
  await video.evaluate((el: HTMLVideoElement) => el.dispatchEvent(new Event('pause')));

  await page.reload();
  const block = page.locator('.block.video.clip');
  await expect(block.getByText('Picking up at 0:19, where you left off.')).toBeVisible();
  await expect.poll(() => block.locator('video').evaluate((el: HTMLVideoElement) => Math.round(el.currentTime))).toBe(19);

  await block.getByRole('button', { name: 'Start from the beginning' }).click();
  await expect(block.getByText('Picking up at', { exact: false })).toHaveCount(0);
  expect(await block.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime)).toBe(0);
  expect(errors).toEqual([]);
});

test('a clip played to the end is marked watched and starts over next time', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openLesson(page);
  const block = page.locator('.block.video.clip');
  await expect(block.getByText('Watched', { exact: true })).toHaveCount(0);
  const duration = await block.locator('video').evaluate(async (el: HTMLVideoElement) => {
    if (el.readyState < 1) await new Promise((r) => el.addEventListener('loadedmetadata', r, { once: true }));
    return el.duration;
  });
  await playFrom(page, duration - 1);
  await expect(block.getByText('Watched', { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.reload();
  const again = page.locator('.block.video.clip');
  await expect(again.getByText('Watched', { exact: true })).toBeVisible();
  await expect(again.getByText('Picking up at', { exact: false })).toHaveCount(0);
  expect(await again.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime)).toBe(0);

  // The unit page marks the lesson's video as watched; lessons not watched still say "Video".
  await page.goto('./#/unit/elektrotechnik-leistung-leitungen/m6');
  const card = page.locator('.cf-lesson-block').filter({ has: page.getByRole('heading', { name: 'Oberschwingungen', exact: true }) });
  await expect(card.getByText('Video watched')).toBeVisible();
  await expect(page.getByText('Video watched')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('subtitles and the transcript follow the clip, and the choices are kept', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openLesson(page);
  const block = page.locator('.block.video.clip');
  const subs = block.getByRole('button', { name: 'Subtitles' });
  await expect(subs).toHaveAttribute('aria-pressed', 'false');
  await subs.click();
  await expect(subs).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => block.locator('video').evaluate((el: HTMLVideoElement) => el.textTracks[0]?.mode)).toBe('showing');
  await block.getByRole('button', { name: 'Playback speed 1×. Tap to change.' }).click();

  await block.getByText('Transcript: tap a line to hear it').click();
  const lines = block.getByRole('list', { name: 'Transcript: tap a line to hear it' });
  await expect(lines.getByText('In German: Oberschwingungen.')).toBeVisible();
  await lines.getByRole('button', { name: /That adds small extra waves/ }).click();
  const video = block.locator('video');
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(13.8);
  await expect(lines.getByRole('button', { name: /That adds small extra waves/ })).toHaveAttribute('aria-current', 'true');
  await video.evaluate((el: HTMLVideoElement) => el.pause());

  await page.reload();
  const again = page.locator('.block.video.clip');
  await expect(again.getByRole('button', { name: 'Subtitles' })).toHaveAttribute('aria-pressed', 'true');
  await expect(again.getByRole('button', { name: 'Playback speed 1.25×. Tap to change.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a short seek past a stop while playing does not stop the clip', async ({ page }) => {
  // Dragging the seek bar moves in small steps while the clip keeps playing (Firefox does this);
  // that is the learner seeking, not playback reaching the question.
  await openLesson(page);
  const block = page.locator('.block.video.clip');
  const video = block.locator('video');
  await playFrom(page, 47.6);
  await video.evaluate((el: HTMLVideoElement) => (el.currentTime = 48.9));
  await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(49.6);
  await expect(block.locator('.clip-question')).toHaveCount(0);
  expect(await video.evaluate((el: HTMLVideoElement) => el.paused)).toBe(false);
});

test('the strip under the clip shows the stops, and a question can be heard again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await openLesson(page);
  const block = page.locator('.block.video.clip');
  await expect(block.locator('.clip-map-stop')).toHaveCount(4);

  // A tap on the strip's third mark opens that stop, like the list does.
  await block.locator('.clip-map-stop').nth(2).click();
  const card = block.locator('.clip-question');
  await expect(card.getByText('Paused at 0:48', { exact: false })).toBeVisible();

  // "Hear it again" goes back 15 seconds, plays, and stops at the same question again.
  await block.locator('video').evaluate((el: HTMLVideoElement) => (el.muted = true));
  await card.getByRole('button', { name: 'Hear the last bit again' }).click();
  await expect(card).toHaveCount(0);
  const back = await block.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime);
  expect(back).toBeGreaterThan(33);
  expect(back).toBeLessThan(36);
  await expect(block.locator('.clip-question').getByText('Paused at 0:48', { exact: false })).toBeVisible({ timeout: 25_000 });
  expect(errors).toEqual([]);
});

test.describe('offline', () => {
  // This one needs the app's service worker, which the other tests keep switched off.
  test.use({ serviceWorkers: 'allow' });

  test('a clip that is not saved streams past the service worker', async ({ page }) => {
    // Firefox and Safari stall or log "ServiceWorker intercepted the request and encountered an
    // unexpected error" when a worker sits between a video and its range requests.
    await openLesson(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

    const clips: { url: string; viaWorker: boolean }[] = [];
    const swErrors: string[] = [];
    page.on('response', (res) => {
      if (/\.mp4(\?|$)/.test(res.url())) clips.push({ url: res.url(), viaWorker: res.fromServiceWorker() });
    });
    page.on('console', (msg) => {
      if (/ServiceWorker/i.test(msg.text()) && /\.mp4/.test(msg.text())) swErrors.push(msg.text());
    });
    await page.reload();
    await playFrom(page, 30);
    await expect.poll(() => page.locator('.block.video video').evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(31);
    // Firefox does not always report media responses to the test, so the address is checked too.
    expect(await page.locator('.block.video video').evaluate((el: HTMLVideoElement) => el.currentSrc)).toMatch(/\.mp4\?stream$/);
    expect(clips.filter((c) => c.viaWorker)).toEqual([]);
    expect(swErrors).toEqual([]);
  });

  test('a clip saved offline plays without a connection', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await openLesson(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // The worker takes over the page from the next load on.
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

    const block = page.locator('.block.video.clip');
    await block.getByRole('button', { name: 'Save offline' }).click();
    await expect(block.getByRole('button', { name: 'Saved offline' })).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.locator('.block.video.clip').getByRole('button', { name: 'Saved offline' })).toBeVisible();

    await context.setOffline(true);
    await playFrom(page, 30);
    await expect.poll(() => page.locator('.block.video video').evaluate((el: HTMLVideoElement) => el.currentTime), { timeout: 10_000 }).toBeGreaterThan(31);
    expect(await page.locator('.video-offline').count()).toBe(0);

    // Taking it off the device again.
    await context.setOffline(false);
    await page.locator('.block.video.clip').getByRole('button', { name: 'Saved offline' }).click();
    await expect(page.locator('.block.video.clip').getByRole('button', { name: 'Save offline' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('the course settings save every clip at once, and remove them again', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await openLesson(page);
    await page.goto('./#/settings/elektrotechnik-leistung-leitungen');
    const box = page.getByRole('group', { name: 'Videos on this device' });
    await expect(box.getByText('0 of 24 videos saved')).toBeVisible();
    await box.getByRole('button', { name: 'Save all videos' }).click();
    await expect(box.getByText('24 of 24 videos saved')).toBeVisible({ timeout: 60_000 });
    await expect(box.getByRole('button', { name: 'Save all videos' })).toBeDisabled();

    await page.goto('./#/course/elektrotechnik-leistung-leitungen/m6-l5');
    await expect(page.locator('.block.video.clip').getByRole('button', { name: 'Saved offline' })).toBeVisible();

    await page.goto('./#/settings/elektrotechnik-leistung-leitungen');
    await page.getByRole('group', { name: 'Videos on this device' }).getByRole('button', { name: 'Remove saved videos' }).click();
    await expect(page.getByText('0 of 24 videos saved')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
