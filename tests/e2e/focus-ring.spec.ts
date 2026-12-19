import { test, expect } from '@playwright/test';

// Every element the Tab key reaches shows where focus is: an outline, a ring or a changed border.
test.use({ storageState: { cookies: [], origins: [] } });

const PAGES = ['home', 'library', 'prompt', 'settings', 'unit/linux-kommandozeile/m1'];

for (const route of PAGES) {
  test(`Tab shows a focus ring on ${route}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Keyboard check runs once, on desktop.');
    await page.goto('./#/' + route);
    await expect(page.locator('main, .cf-unit-main').first()).toBeVisible();
    await page.waitForTimeout(400);
    const missing: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const result = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow !== 'none' && cs.boxShadow !== '');
        const label = `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}"`;
        if (ring) return { ok: true, label };
        // A border that changes colour on focus counts too.
        const before = cs.borderColor;
        el.blur();
        const after = getComputedStyle(el).borderColor;
        el.focus({ preventScroll: true });
        return { ok: before !== after && parseFloat(cs.borderTopWidth) >= 1, label };
      });
      if (!result) break;
      if (!result.ok && !missing.includes(result.label)) missing.push(result.label);
    }
    expect(missing).toEqual([]);
  });
}
