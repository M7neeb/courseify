import { test, expect, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';

// Diagrams, pictures and videos in a lesson: each one shows what it can, and when it cannot (a broken
// drawing, a picture that fails to load, no network, a video link that does not exist) the lesson
// still reads well instead of showing a hole.

/** A plain grey PNG of the given size, so the image routes can answer with a real picture. */
function png(width: number, height: number): Buffer {
  const crc = (buf: Buffer) => {
    let c = ~0;
    for (const byte of buf) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 0; // greyscale
  const rows = Buffer.alloc((width + 1) * height, 0x88);
  for (let y = 0; y < height; y++) rows[y * (width + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const DRAWING =
  '<svg viewBox="0 0 200 100" xmlns="http://www.w3.org/2000/svg"><rect class="box" x="10" y="10" width="80" height="50" fill="accent" stroke="ink"/><text x="20" y="40" fill="ink">Input</text></svg>';

function lesson(blocks: unknown[]) {
  return {
    schemaVersion: 2,
    id: 'media-course',
    title: 'Media course',
    modules: [{ id: 'm1', title: 'Pictures', lessons: [{ id: 'm1-l1', title: 'Looking', blocks }] }]
  };
}

async function open(page: Page, blocks: unknown[]) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'media.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(lesson(blocks))) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Media course”.')).toBeVisible();
  await page.goto('./#/course/media-course/m1-l1');
}

const commonsAnswer = {
  query: {
    pages: {
      '2': {
        index: 2,
        title: 'File:Leaf cross section.png',
        imageinfo: [
          {
            mime: 'image/png',
            thumburl: 'https://thumb.wikimedia.org/thumb/960px-leaf.png',
            descriptionurl: 'https://commons.wikimedia.org/wiki/File:Leaf_cross_section.png',
            extmetadata: {
              LicenseShortName: { value: 'CC BY-SA 4.0' },
              LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
              Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:Jane">Jane Doe</a>' }
            }
          }
        ]
      },
      '1': {
        index: 1,
        title: 'File:Leaf photo all rights reserved.jpg',
        imageinfo: [
          {
            mime: 'image/jpeg',
            thumburl: 'https://upload.wikimedia.org/thumb/leaf-unfree.jpg',
            descriptionurl: 'https://commons.wikimedia.org/wiki/File:Leaf_unfree.jpg',
            extmetadata: { LicenseShortName: { value: 'Fair use' } }
          }
        ]
      }
    }
  }
};

const pictureBlock = { id: 'img', type: 'image', url: null, searchTerm: 'leaf cross section', alt: 'A leaf cut open to show its layers', caption: 'Inside a leaf' };

test.describe('diagrams', () => {
  test('a drawing takes the theme colours, has a name and can be enlarged', async ({ page }) => {
    await open(page, [{ id: 'd1', type: 'diagram', svg: DRAWING, alt: 'A box labelled Input', caption: 'The input step' }]);
    const figure = page.locator('.cf-drawing');
    await expect(figure).toHaveClass(/themed/);
    await expect(figure.getByRole('img', { name: 'A box labelled Input' })).toBeVisible();
    await expect(figure.locator('figcaption')).toHaveText('The input step');
    // Its own frame only: it must not pick up the Mermaid chart box (they once shared a class name).
    await expect(page.locator('.cf-diagram')).toHaveCount(0);
    expect(await figure.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');

    // "accent" became the theme's accent colour, not the literal word.
    const colours = await page.evaluate(() => {
      const rect = document.querySelector('.cf-drawing rect.box') as SVGRectElement;
      const probe = document.createElement('span');
      probe.style.color = 'var(--accent)';
      document.body.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      return { fill: getComputedStyle(rect).fill, accent };
    });
    expect(colours.fill).toBe(colours.accent);

    await figure.getByRole('button', { name: /A box labelled Input/ }).click();
    const dialog = page.locator('dialog.cf-drawing-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('a broken drawing shows its description instead', async ({ page }) => {
    await open(page, [{ id: 'd2', type: 'diagram', svg: 'not a drawing at all', alt: 'Three steps in a row', caption: 'The cycle' }]);
    const fallback = page.locator('.cf-drawing .cf-media-fallback');
    await expect(fallback).toBeVisible();
    await expect(fallback).toContainText('Three steps in a row');
    await expect(page.locator('.cf-drawing svg')).toHaveCount(0);
  });

  test('a drawing cannot run scripts or load outside pictures', async ({ page }) => {
    const svg = '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg" onload="window.hacked=1"><script>window.hacked=1</script><image href="https://example.com/x.png"/><circle cx="5" cy="5" r="4" fill="good"/></svg>';
    await open(page, [{ id: 'd3', type: 'diagram', svg, alt: 'A circle' }]);
    await expect(page.locator('.cf-drawing circle')).toHaveCount(1);
    await expect(page.locator('.cf-drawing script, .cf-drawing image')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { hacked?: number }).hacked)).toBeUndefined();
  });
});

test.describe('pictures', () => {
  test('a free picture from Wikimedia Commons can be picked, shows its credit and stays after a reload', async ({ page }) => {
    await page.route('https://commons.wikimedia.org/w/api.php**', (route) => route.fulfill({ json: commonsAnswer, headers: { 'access-control-allow-origin': '*' } }));
    const thumbs: string[] = [];
    await page.route('https://thumb.wikimedia.org/**', (route) => {
      thumbs.push(route.request().url());
      return route.fulfill({ body: png(32, 20), contentType: 'image/png' });
    });
    await open(page, [pictureBlock]);

    const block = page.locator('.block.image');
    await expect(block.getByText('Suggested picture')).toBeVisible();
    await expect(block.getByText('A leaf cut open to show its layers')).toBeVisible();
    await block.getByRole('button', { name: 'Find a free picture' }).click();

    // The "fair use" file is left out; only the freely licensed one is offered.
    const choices = block.locator('.cf-image-choices li');
    await expect(choices).toHaveCount(1);
    // The picker asks for a width Wikimedia serves (330), not one it refuses.
    await expect.poll(() => thumbs.some((u) => u.endsWith('/330px-leaf.png'))).toBe(true);
    await block.getByRole('button', { name: 'Use this picture: Leaf cross section' }).click();

    const img = block.getByRole('img', { name: 'A leaf cut open to show its layers' });
    await expect(img).toHaveAttribute('src', 'https://thumb.wikimedia.org/thumb/960px-leaf.png');
    const credit = block.locator('.cf-image-credit');
    await expect(credit).toContainText('Picture: Jane Doe');
    await expect(credit.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0');

    await page.reload();
    await expect(page.locator('.block.image img')).toHaveAttribute('src', 'https://thumb.wikimedia.org/thumb/960px-leaf.png');
    await expect(page.locator('.cf-image-credit')).toContainText('Jane Doe');
  });

  test('when Commons cannot be reached the learner is told and can try again', async ({ page }) => {
    let calls = 0;
    await page.route('https://commons.wikimedia.org/w/api.php**', (route) => {
      calls++;
      return route.abort('failed');
    });
    await open(page, [pictureBlock]);
    const block = page.locator('.block.image');
    await block.getByRole('button', { name: 'Find a free picture' }).click();
    await expect(block.getByRole('alert')).toHaveText('Wikimedia Commons could not be reached.');
    await block.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => calls).toBe(2);
    await expect(block.getByText('A leaf cut open to show its layers')).toBeVisible();
  });

  test('a picture that fails to load shows what it was meant to show', async ({ page }) => {
    await page.route('https://upload.wikimedia.org/**', (route) => route.fulfill({ status: 404, body: '' }));
    await open(page, [{ ...pictureBlock, url: 'https://upload.wikimedia.org/gone.png' }]);
    const block = page.locator('.block.image');
    await expect(block.getByText('This picture could not be loaded. What it shows:')).toBeVisible();
    await expect(block.getByText('A leaf cut open to show its layers')).toBeVisible();
    await expect(block.locator('img')).toHaveCount(0);
  });

  test('offline, a picture says so instead of breaking', async ({ page, context }) => {
    // Hold the picture back until the browser is offline, then let it fail.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('https://upload.wikimedia.org/**', async (route) => {
      await held;
      await route.abort('internetdisconnected').catch(() => undefined);
    });
    await open(page, [{ ...pictureBlock, url: 'https://upload.wikimedia.org/leaf.png' }]);
    await expect(page.locator('.cf-image-frame.loading')).toBeVisible();
    await context.setOffline(true);
    release();
    const block = page.locator('.block.image');
    await expect(block.getByText('You are offline, so this picture cannot load. What it shows:')).toBeVisible();
    await expect(block.getByText('A leaf cut open to show its layers')).toBeVisible();
    await context.setOffline(false);
  });
});

test.describe('videos', () => {
  test('a video with only search words offers a YouTube search', async ({ page }) => {
    await open(page, [{ id: 'v1', type: 'video', searchTerm: 'photosynthesis light reactions', title: 'How light becomes sugar' }]);
    const card = page.locator('.cf-video-search');
    await expect(card.getByRole('heading', { name: 'How light becomes sugar' })).toBeVisible();
    await expect(card.getByRole('link', { name: 'Search YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/results?search_query=photosynthesis%20light%20reactions');
    await expect(page.locator('iframe')).toHaveCount(0);
  });

  test('a link to a video that does not exist turns into a search', async ({ page }) => {
    // YouTube answers an unknown id with a 120 x 90 placeholder thumbnail.
    await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ body: png(120, 90), contentType: 'image/png' }));
    await page.route(/youtube(-nocookie)?\.com/, (route) => route.abort());
    await open(page, [{ id: 'v2', type: 'video', url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA', title: 'Made-up video' }]);
    const card = page.locator('.cf-video-search');
    await expect(card).toContainText('The video linked here is no longer available.');
    await expect(card.getByRole('link', { name: 'Search YouTube' })).toHaveAttribute('href', /search_query=Made-up%20video$/);
  });
});
