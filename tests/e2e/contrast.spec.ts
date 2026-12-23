import { test, expect, type Page } from '@playwright/test';
import { COLOR_THEMES } from '../../src/core/themes.ts';

// Every theme, light and dark, on the main screens: each piece of text that is drawn must reach
// WCAG AA against what is really behind it (4.5:1, or 3:1 for large text). The unit test in
// core/themes.test.ts checks the palettes; this one catches a screen that mixes its own colours.

test.use({ storageState: { cookies: [], origins: [] } });

const PAGES = ['home', 'library', 'prompt', 'settings', 'my-cards', 'calendar', 'school', 'subjects', 'homework', 'timetable', 'grades', 'session', 'drills/resistor', 'notebook', 'formulas', 'formulas/drop', 'tests', 'tests/typing', 'tests/sure/run', 'unit/linux-kommandozeile/m1', 'course/linux-kommandozeile'];

/** Text that fails, as "page: text (ratio)" lines. Runs in the page. */
function scan(): string[] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const rgba = (css: string): [number, number, number, number] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r!, g!, b!, a! / 255];
  };
  const lum = ([r, g, b]: number[]) =>
    [r!, g!, b!].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!));

  /** The solid colour behind an element, or null when a picture or gradient is in the way. */
  function backdrop(el: Element): number[] | null {
    const layers: number[][] = [];
    for (let node: Element | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none' && node !== document.body && node !== document.documentElement) return null;
      const c = rgba(style.backgroundColor);
      if (c[3] > 0) {
        layers.push(c);
        if (c[3] >= 1) break;
      }
    }
    let colour = [255, 255, 255];
    const last = layers[layers.length - 1];
    if (!last || last[3]! < 1) colour = rgba(getComputedStyle(document.documentElement).backgroundColor).slice(0, 3);
    for (const layer of layers.reverse()) colour = over(layer, colour);
    return colour;
  }

  function faded(el: Element): boolean {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (Number(style.opacity) < 1 || style.visibility !== 'visible') return true;
      if (node.matches(':disabled, [aria-disabled="true"], [aria-hidden="true"], [inert]')) return true;
    }
    return false;
  }

  const failures: string[] = [];
  const walker = document.createTreeWalker(document.querySelector('.cf-app') ?? document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const el = text.parentElement;
    if (!el || seen.has(el) || !text.textContent?.trim()) continue;
    seen.add(el);
    if (el.closest('svg, script, style, noscript, option, .cf-sr-only, .sr-only, .visually-hidden')) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) continue;
    // Closed menus (<details>) and anything else the browser does not draw.
    if (!el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) continue;
    if (faded(el)) continue;
    const style = getComputedStyle(el);
    const bg = backdrop(el);
    if (!bg) continue;
    const fg = over(rgba(style.color), bg);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a! + 0.05) / (b! + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5) - 0.01) failures.push(`"${text.textContent.trim().slice(0, 40)}" ${ratio.toFixed(2)}`);
  }
  return failures;
}

async function pickTheme(page: Page, theme: string, mode: 'light' | 'dark') {
  await page.goto('./#/settings');
  await page.getByLabel('Light or dark').selectOption(mode);
  await page.locator(`[data-theme-tile="${theme}"]`).click();
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', theme);
}

for (const theme of COLOR_THEMES) {
  test(`every text in the ${theme} theme is readable, light and dark`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'colours do not depend on the screen size');
    test.setTimeout(90_000);
    const failures: string[] = [];
    for (const mode of ['light', 'dark'] as const) {
      await pickTheme(page, theme, mode);
      for (const route of PAGES) {
        await page.goto(`./#/${route}`);
        await expect(page.locator('main').first()).toBeVisible();
        await page.waitForTimeout(250);
        // The menu fades from one page's link to the next; on a busy machine that takes longer than the wait.
        await page.waitForFunction(() => !document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'));
        for (const line of await page.evaluate(scan)) failures.push(`${mode} #/${route}: ${line}`);
      }
      await page.goto('./#/home');
      await page.getByRole('button', { name: 'Ask a question', exact: true }).click();
      await page.waitForTimeout(250);
      for (const line of await page.evaluate(scan)) failures.push(`${mode} chat: ${line}`);
      await page.getByRole('button', { name: 'Chat settings' }).click();
      for (const line of await page.evaluate(scan)) failures.push(`${mode} chat settings: ${line}`);
    }
    expect(failures).toEqual([]);
  });
}
