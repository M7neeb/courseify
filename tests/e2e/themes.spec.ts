import { test, expect } from '@playwright/test';

// The themes in Settings: each one changes colours, type and corners for the whole app, is kept
// after a reload, and leaves the Games area with its own look.

const css = (prop: string) => getComputedStyle(document.documentElement).getPropertyValue(prop).trim();

test('picking a theme recolours the app, changes its type and is kept after a reload', async ({ page }) => {
  await page.goto('./#/settings');
  const tiles = page.locator('[data-theme-tile]');
  await expect(tiles).toHaveCount(6);
  // A first start is dark, in the Board theme.
  await expect(page.locator('[data-theme-tile="board"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByLabel('Light or dark')).toHaveValue('dark');
  await page.getByLabel('Light or dark').selectOption('light');

  await page.locator('[data-theme-tile="walnut"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'walnut');
  expect(await page.evaluate(css, '--bg')).toBe('#efe9e1');
  expect(await page.evaluate(css, '--radius-ctl')).toBe('4px');
  await page.goto('./#/');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Source Serif 4/);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'walnut');
  await page.goto('./#/settings');
  await expect(page.locator('[data-theme-tile="walnut"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-theme-tile="clock"]').click();
  expect(await page.evaluate(css, '--accent')).toBe('#775000');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Barlow/);
  // The phone's status bar follows the header, a graphite band in Clock.
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1b1c1f');
  await expect(page.locator('.cf-header')).toHaveCSS('background-color', 'rgb(27, 28, 31)');
});

test('every theme is built like Board: raised keys in one colour, a dark bar, no marked titles', async ({ page }) => {
  const fonts = new Set<string>();
  const accents = new Set<string>();
  for (const theme of ['board', 'sea', 'walnut', 'marble', 'clock', 'rosewood']) {
    await page.goto('./#/settings');
    await page.getByLabel('Light or dark').selectOption('light');
    await page.locator(`[data-theme-tile="${theme}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', theme);
    await expect(page.locator('html')).toHaveAttribute('data-head-band', 'true');
    await expect(page.locator('h1').first()).toHaveCSS('text-decoration-line', 'none');
    accents.add(await page.evaluate(css, '--accent'));
    fonts.add(await page.locator('h1').first().evaluate((el) => getComputedStyle(el).fontFamily.split(',')[0]!));
    await page.goto('./#/home');
    await expect.poll(() => page.locator('main :is(.btn, .cf-btn)').evaluateAll((els) => els.filter((el) => getComputedStyle(el).boxShadow.includes('inset')).length), theme).toBeGreaterThan(0);
  }
  expect(accents.size).toBe(6);
  expect(fonts.size).toBe(6);
});

test('Board looks like the Games area, and the Games area looks the same in every theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./#/settings');
  await page.locator('[data-theme-tile="board"]').click();
  expect(await page.evaluate(css, '--bg')).toBe('#302e2b');
  expect(await page.evaluate(css, '--accent')).toBe('#81b64c');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1f1e1b');

  for (const theme of ['clock', 'walnut']) {
    await page.goto('./#/settings');
    await page.locator(`[data-theme-tile="${theme}"]`).click();
    await page.goto('./#/games');
    // The page change runs in a view transition, so the Games area arrives a frame later.
    await expect.poll(() => page.evaluate(css, '--bg')).toBe('#302e2b');
    expect(await page.evaluate(css, '--radius-ctl')).toBe('6px');
    // The same board for a logo as everywhere, in green.
    await expect(page.locator('.cf-header .cf-brand-mark')).toHaveCSS('background-image', /conic-gradient.*rgb\(115, 149, 82\)/);
    await expect(page.getByRole('heading', { name: 'Study games' })).toHaveCSS('font-family', /Source Sans 3/);
  }
});

test('the light or dark setting gives each theme its dark palette', async ({ page }) => {
  await page.goto('./#/settings');
  await page.locator('[data-theme-tile="marble"]').click();
  await page.getByLabel('Light or dark').selectOption('light');
  expect(await page.evaluate(css, '--bg')).toBe('#f1f1f1');
  await page.getByLabel('Light or dark').selectOption('dark');
  expect(await page.evaluate(css, '--bg')).toBe('#000000');
  // The tiles preview the dark palettes too.
  await expect(page.locator('[data-theme-tile="marble"] .cf-theme-sample')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});
