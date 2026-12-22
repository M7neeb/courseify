import { test, expect } from '@playwright/test';

// The themes in Settings: each one changes colours, type and corners for the whole app, is kept
// after a reload, and leaves the Games area with its own look.

const css = (prop: string) => getComputedStyle(document.documentElement).getPropertyValue(prop).trim();

test('picking a theme recolours the app, changes its type and is kept after a reload', async ({ page }) => {
  await page.goto('./#/settings');
  const tiles = page.locator('[data-theme-tile]');
  await expect(tiles).toHaveCount(8);
  // A first start is dark, in the Board theme.
  await expect(page.locator('[data-theme-tile="board"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByLabel('Light or dark')).toHaveValue('dark');
  await page.getByLabel('Light or dark').selectOption('light');

  await page.locator('[data-theme-tile="paper"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper');
  expect(await page.evaluate(css, '--bg')).toBe('#ffe7d8');
  expect(await page.evaluate(css, '--radius-ctl')).toBe('2px');
  await page.goto('./#/');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Source Serif 4/);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper');
  await page.goto('./#/settings');
  await expect(page.locator('[data-theme-tile="paper"]')).toHaveAttribute('aria-pressed', 'true');

  await page.locator('[data-theme-tile="harbour"]').click();
  expect(await page.evaluate(css, '--accent')).toBe('#07596a');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Atkinson Hyperlegible/);
  // The phone's status bar follows the header, which in Harbour is a petrol band.
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#063a47');
  await expect(page.locator('.cf-header')).toHaveCSS('background-color', 'rgb(6, 58, 71)');
});

test('the themes differ in shape, not only in colour', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByLabel('Light or dark').selectOption('light');
  const pick = async (theme: string) => {
    await page.goto('./#/settings');
    await page.locator(`[data-theme-tile="${theme}"]`).click();
    await page.goto('./#/stats');
  };
  // Ink: a heavy black rule under the bar, square corners, no boxes.
  await pick('ink');
  await expect(page.locator('.cf-header')).toHaveCSS('border-bottom', '4px solid rgb(10, 10, 10)');
  await expect(page.locator('.cf-card').first()).toHaveCSS('border-left-width', '0px');
  await expect(page.locator('.cf-card').first()).toHaveCSS('border-top-left-radius', '0px');
  await expect(page.locator('h1').first()).toHaveCSS('font-family', /Archivo/);
  // Paper: the bar is the page, with a double rule under it; no highlighter on titles.
  await pick('paper');
  await expect(page.locator('.cf-header')).toHaveCSS('border-bottom-style', 'double');
  await expect(page.locator('h1').first()).toHaveCSS('text-decoration-line', 'none');
  // Citrus: a tangerine bar with dark letters, round buttons.
  await pick('citrus');
  await expect(page.locator('.cf-header')).toHaveCSS('background-color', 'rgb(255, 143, 51)');
  await expect(page.locator('.cf-header .cf-brand')).toHaveCSS('color', 'rgb(42, 18, 0)');
  await expect(page.locator('.cf-card').first()).toHaveCSS('border-top-left-radius', '22px');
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
  expect(await page.evaluate(css, '--bg')).toBe('#ffffff');
  await page.getByLabel('Light or dark').selectOption('dark');
  expect(await page.evaluate(css, '--bg')).toBe('#000000');
  // The tiles preview the dark palettes too.
  await expect(page.locator('[data-theme-tile="ink"] .cf-theme-sample')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
});
