import { test, expect } from '@playwright/test';
import { COLOR_THEMES } from '../../src/core/themes.ts';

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

test('the white clock of the iPhone is readable on the bar of every theme, day and night', async ({ page }) => {
  await page.goto('./#/settings');
  for (const mode of ['light', 'dark']) {
    await page.getByLabel('Light or dark').selectOption(mode);
    for (const theme of COLOR_THEMES) {
      await page.locator(`[data-theme-tile="${theme}"]`).click();
      await expect(page.locator('html')).toHaveAttribute('data-color-theme', theme);
      // No theme needs the emergency strip: its own bar is dark enough.
      await expect.poll(() => page.evaluate(() => document.documentElement.dataset.statusStrip ?? null), `${theme} ${mode}`).toBeNull();
    }
  }
});
