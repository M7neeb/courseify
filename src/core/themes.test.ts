import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_THEMES, FEELS, PALETTES, normalizeColorTheme, themeCss, type Palette } from './themes.ts';

const TOKENS: (keyof Palette)[] = [
  'bg',
  'surface',
  'ink',
  'muted',
  'line',
  'accent',
  'accentInk',
  'accentSoft',
  'good',
  'bad',
  'mark',
  'markInk',
  'marker'
];

test('the five themes are present', () => {
  assert.equal(COLOR_THEMES.length, 5);
  for (const name of ['default', 'board', 'paper', 'ink', 'harbour']) {
    assert.ok((COLOR_THEMES as readonly string[]).includes(name), `missing theme ${name}`);
  }
});

test('every theme defines a complete light and dark palette', () => {
  for (const name of COLOR_THEMES) {
    const theme = PALETTES[name];
    assert.ok(theme, `${name} has no palette`);
    for (const mode of ['light', 'dark'] as const) {
      for (const token of TOKENS) {
        const value = theme[mode][token];
        assert.equal(typeof value, 'string', `${name}.${mode}.${token} is not a string`);
        assert.ok(value.trim().length > 0, `${name}.${mode}.${token} is empty`);
      }
    }
  }
});

test('a saved old theme moves to the closest new one', () => {
  const old = ['mono', 'slate', 'ocean', 'midnight', 'mint', 'forest', 'sunset', 'amber', 'rose', 'lavender'];
  for (const name of old) assert.ok(normalizeColorTheme(name), `${name} has nowhere to go`);
  assert.equal(normalizeColorTheme('forest'), 'board');
  assert.equal(normalizeColorTheme('slate'), 'ink');
  assert.equal(normalizeColorTheme('ocean'), 'harbour');
  assert.equal(normalizeColorTheme('sunset'), 'paper');
  assert.equal(normalizeColorTheme('paper'), 'paper');
  assert.equal(normalizeColorTheme('neon'), undefined);
});

test('every theme has its own type and corners in the CSS', () => {
  const css = themeCss();
  for (const name of COLOR_THEMES) {
    const f = FEELS[name];
    assert.ok(f.display && f.serif && f.sans, `${name} has no fonts`);
    assert.ok(css.includes(`:root[data-color-theme='${name}']{--sans:`), `${name} feel missing`);
  }
  assert.ok(FEELS.paper.display.includes('Source Serif 4'));
  assert.ok(css.includes('--radius-ctl:'));
});

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

test('text and links are readable in every theme', () => {
  for (const name of COLOR_THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      const p = PALETTES[name][mode];
      const where = `${name} ${mode}`;
      assert.ok(contrast(p.ink, p.bg) >= 7, `${where}: text`);
      assert.ok(contrast(p.muted, p.surface) >= 4.5, `${where}: muted text`);
      assert.ok(contrast(p.accent, p.surface) >= 4.5, `${where}: links on cards`);
      assert.ok(contrast(p.accent, p.bg) >= 4.5, `${where}: links on the page`);
      // Board at night copies the Games area's white-on-green buttons (bold and large there).
      if (!(name === 'board' && mode === 'dark')) assert.ok(contrast(p.accentInk, p.accent) >= 4.5, `${where}: button text`);
    }
  }
});

test('the generated CSS covers every theme in light, dark and system', () => {
  const css = themeCss();
  for (const name of COLOR_THEMES) {
    assert.ok(css.includes(`[data-color-theme='${name}']`), `css missing ${name}`);
  }
  assert.ok(css.includes("prefers-color-scheme: dark"));
  assert.ok(css.includes('--accent-soft:'));
});
