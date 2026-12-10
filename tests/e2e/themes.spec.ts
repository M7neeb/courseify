import { test, expect } from '@playwright/test';

// The themes in Settings: each one changes colours, type and corners for the whole app, is kept
// after a reload, and leaves the Games area with its own look.

const css = (prop: string) => getComputedStyle(document.documentElement).getPropertyValue(prop).trim();

test('picking a theme recolours the app, changes its type and is kept after a reload', async ({ page }) => {
  await page.goto('./#/settings');
  const tiles = page.locator('[data-theme-tile]');
  await expect(tiles).toHaveCount(5);
  await expect(page.locator('[data-theme-tile="default"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-theme-tile="paper"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper');
  expect(await page.evaluate(css, '--bg')).toBe('#f3eee3');
  expect(await page.evaluate(css, '--radius-ctl')).toBe('4px');
  await page.goto('./#/');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Source Serif 4/);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper');
  await page.goto('./#/settings');
  await expect(page.locator('[data-theme-tile="paper"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-theme-tile="harbour"]').click();
  expect(await page.evaluate(css, '--accent')).toBe('#0d5c6b');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Atkinson Hyperlegible/);
  // The phone's status bar follows the header.
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#ffffff');
});

test('Board looks like the Games area, and the Games area looks the same in every theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./#/settings');
  await page.locator('[data-theme-tile="board"]').click();
  expect(await page.evaluate(css, '--bg')).toBe('#302e2b');
  expect(await page.evaluate(css, '--accent')).toBe('#81b64c');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#262522');

  for (const theme of ['harbour', 'paper']) {
    await page.goto('./#/settings');
    await page.locator(`[data-theme-tile="${theme}"]`).click();
    await page.goto('./#/games');
    expect(await page.evaluate(css, '--bg')).toBe('#302e2b');
    expect(await page.evaluate(css, '--radius-ctl')).toBe('6px');
    await expect(page.getByRole('heading', { name: 'Study games' })).toHaveCSS('font-family', /Source Sans 3/);
  }
});

test('the light or dark setting gives each theme its dark palette', async ({ page }) => {
  await page.goto('./#/settings');
  await page.locator('[data-theme-tile="ink"]').click();
  expect(await page.evaluate(css, '--bg')).toBe('#f8f8f6');
  await page.getByLabel('Light or dark').selectOption('dark');
  expect(await page.evaluate(css, '--bg')).toBe('#0e0e0e');
  // The tiles preview the dark palettes too.
  await expect(page.locator('[data-theme-tile="ink"] .cf-theme-sample')).toHaveCSS('background-color', 'rgb(14, 14, 14)');
});
