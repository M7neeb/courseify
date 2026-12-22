import { test, expect } from '@playwright/test';

// The home-screen app on an iPhone: a start-up picture for every screen size, a see-through
// status bar, and a dark strip behind the clock where the header is light.

test('every start-up picture exists and matches its screen size', async ({ page, request }) => {
  await page.goto('./');
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'black-translucent');
  const links = await page.locator('link[rel="apple-touch-startup-image"]').evaluateAll((els) =>
    els.map((el) => ({ href: (el as HTMLLinkElement).href, media: (el as HTMLLinkElement).media }))
  );
  expect(links.length).toBeGreaterThanOrEqual(10);
  for (const { href, media } of links) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
    const png = await res.body();
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    const m = media.match(/device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)/)!;
    expect([width, height], href).toEqual([Number(m[1]) * Number(m[3]), Number(m[2]) * Number(m[3])]);
  }
});

test('a light header gets a dark strip behind the clock, a dark one does not', async ({ page }) => {
  await page.goto('./#/settings');
  // The first start is dark.
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.statusStrip ?? null)).toBeNull();
  await page.getByLabel('Light or dark').selectOption('light');
  await page.locator('[data-theme-tile="default"]').click();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.statusStrip ?? null)).toBe('dark');
  await page.locator('[data-theme-tile="blueprint"]').click();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.statusStrip ?? null)).toBeNull();
});
