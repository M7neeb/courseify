import { test, expect } from '@playwright/test';

// The themes in Settings: each one changes colours, type and corners for the whole app, is kept
// after a reload, and leaves the Games area with its own look.

const css = (prop: string) => getComputedStyle(document.documentElement).getPropertyValue(prop).trim();

test('picking a theme recolours the app, changes its type and is kept after a reload', async ({ page }) => {
  await page.goto('./#/settings');
  const tiles = page.locator('[data-theme-tile]');
  await expect(tiles).toHaveCount(5);
  // A first start is dark, in the Board theme.
  await expect(page.locator('[data-theme-tile="board"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByLabel('Light or dark')).toHaveValue('dark');
  await page.getByLabel('Light or dark').selectOption('light');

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
  // The phone's status bar follows the header, which in Harbour is a sea-green band.
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0d4f5c');
  await expect(page.locator('.cf-header')).toHaveCSS('background-color', 'rgb(13, 79, 92)');
});

test('the themes differ in shape, not only in colour', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByLabel('Light or dark').selectOption('light');
  const pick = async (theme: string) => {
    await page.goto('./#/settings');
    await page.locator(`[data-theme-tile="${theme}"]`).click();
    await page.goto('./#/stats');
  };
  // Ink: a black top bar, square corners and heavy outlines.
  await pick('ink');
  await expect(page.locator('.cf-header')).toHaveCSS('background-color', 'rgb(20, 20, 20)');
  await expect(page.locator('.cf-card').first()).toHaveCSS('border-top-width', '2px');
  await expect(page.locator('.cf-card').first()).toHaveCSS('border-top-left-radius', '0px');
  // Paper: the bar is the page, with a double rule under it; no highlighter on titles.
  await pick('paper');
  await expect(page.locator('.cf-header')).toHaveCSS('border-bottom-style', 'double');
  await expect(page.locator('h1').first()).toHaveCSS('text-decoration-line', 'none');
  // Harbour: no outlines, a soft shadow and round buttons.
  await pick('harbour');
  await expect(page.locator('.cf-card').first()).toHaveCSS('box-shadow', /10px 28px/);
  // Notebook keeps its highlighter.
  await pick('default');
  await expect(page.locator('h1').first()).toHaveCSS('text-decoration-line', 'underline');
});

test('Board looks like the Games area, and the Games area looks the same in every theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./#/settings');
  await page.locator('[data-theme-tile="board"]').click();
  expect(await page.evaluate(css, '--bg')).toBe('#302e2b');
  expect(await page.evaluate(css, '--accent')).toBe('#81b64c');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1f1e1b');

  for (const theme of ['harbour', 'paper']) {
    await page.goto('./#/settings');
    await page.locator(`[data-theme-tile="${theme}"]`).click();
    await page.goto('./#/games');
    // The page change runs in a view transition, so the Games area arrives a frame later.
    await expect.poll(() => page.evaluate(css, '--bg')).toBe('#302e2b');
    expect(await page.evaluate(css, '--radius-ctl')).toBe('6px');
    await expect(page.getByRole('heading', { name: 'Study games' })).toHaveCSS('font-family', /Source Sans 3/);
  }
});

test('the light or dark setting gives each theme its dark palette', async ({ page }) => {
  await page.goto('./#/settings');
  await page.locator('[data-theme-tile="ink"]').click();
  await page.getByLabel('Light or dark').selectOption('light');
  expect(await page.evaluate(css, '--bg')).toBe('#f8f8f6');
  await page.getByLabel('Light or dark').selectOption('dark');
  expect(await page.evaluate(css, '--bg')).toBe('#0e0e0e');
  // The tiles preview the dark palettes too.
  await expect(page.locator('[data-theme-tile="ink"] .cf-theme-sample')).toHaveCSS('background-color', 'rgb(14, 14, 14)');
});
