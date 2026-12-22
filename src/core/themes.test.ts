import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_THEMES, FEELS, MASTERY_RAMPS, PALETTES, contrastRatio, isHeadBand, normalizeColorTheme, themeCss, type Palette } from './themes.ts';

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
  'marker',
  'head',
  'headInk',
  'cta',
  'ctaInk',
  'tile',
  'tileInk',
  'square'
];

test('the six themes are present, the chess one first', () => {
  assert.deepEqual([...COLOR_THEMES], ['board', 'sea', 'walnut', 'marble', 'clock', 'rosewood']);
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
  const moved = { default: 'sea', paper: 'walnut', ink: 'marble', harbour: 'clock', blueprint: 'sea', chalk: 'board', citrus: 'clock', forest: 'board', slate: 'marble', ocean: 'sea', rose: 'rosewood' };
  for (const [old, now] of Object.entries(moved)) assert.equal(normalizeColorTheme(old), now, old);
  for (const old of ['mono', 'midnight', 'mint', 'sunset', 'amber', 'lavender']) assert.ok(normalizeColorTheme(old), `${old} has nowhere to go`);
  for (const name of COLOR_THEMES) assert.equal(normalizeColorTheme(name), name);
  assert.equal(normalizeColorTheme('neon'), undefined);
});

/** How far a colour is from grey, 0 to 255. */
const tint = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...c) - Math.min(...c);
};

test('the ground of every theme is a neutral grey or white; only the accent has a colour', () => {
  for (const name of COLOR_THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      const p = PALETTES[name][mode];
      for (const token of ['bg', 'surface', 'line', 'muted'] as const) assert.ok(tint(p[token]) <= 32, `${name} ${mode}: ${token} is coloured (${tint(p[token])})`);
      assert.ok(name === 'marble' ? tint(p.accent) === 0 : tint(p.accent) > 60, `${name} ${mode}: accent`);
    }
  }
});

test('every theme has its own type and corners in the CSS', () => {
  const css = themeCss();
  for (const name of COLOR_THEMES) {
    const f = FEELS[name];
    assert.ok(f.display && f.serif && f.sans, `${name} has no fonts`);
    assert.ok(css.includes(`:root[data-color-theme='${name}']{--sans:`), `${name} feel missing`);
  }
  assert.ok(FEELS.walnut.display.includes('Source Serif 4'));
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

// WCAG AA: 4.5:1 for text, 3:1 for large text and the edges of controls. Text that is read all day asks
// for more: small grey lines are the first thing to go in sunlight. A new theme that misses
// any of these fails here before it can ship.
const TEXT_PAIRS: [keyof Palette, keyof Palette, number, string][] = [
  ['ink', 'bg', 12, 'text on the page'],
  ['ink', 'surface', 14, 'text on cards'],
  ['muted', 'surface', 6.5, 'muted text on cards'],
  ['muted', 'bg', 5.5, 'muted text on the page'],
  ['accent', 'surface', 4.5, 'links on cards'],
  ['accent', 'bg', 4.5, 'links on the page'],
  ['accentInk', 'accent', 4.5, 'button text'],
  ['ink', 'accentSoft', 4.5, 'text on a selected row'],
  ['accent', 'accentSoft', 4.5, 'a selected link'],
  ['good', 'surface', 4.5, 'right answers'],
  ['bad', 'surface', 4.5, 'wrong answers'],
  ['good', 'bg', 4.5, 'right answers on the page'],
  ['bad', 'bg', 4.5, 'wrong answers on the page'],
  ['markInk', 'mark', 4.5, 'highlighted key points'],
  ['ink', 'marker', 4.5, 'selected text'],
  ['headInk', 'head', 7, 'top bar text'],
  ['ctaInk', 'cta', 4.5, 'main button text'],
  ['tileInk', 'tile', 3, 'the number of the day']
];

test('text, links and feedback are readable in every theme (WCAG AA)', () => {
  const failures: string[] = [];
  for (const name of COLOR_THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      const p = PALETTES[name][mode];
      for (const [fg, bg, min, what] of TEXT_PAIRS) {
        const ratio = contrast(p[fg], p[bg]);
        if (ratio < min) failures.push(`${name} ${mode}: ${what} (${fg} on ${bg}) is ${ratio.toFixed(2)}, needs ${min}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test('the contrast helper agrees with the WCAG formula', () => {
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff') * 10) / 10, 21);
  assert.equal(contrastRatio('#777777', '#777777'), 1);
  for (const name of COLOR_THEMES) {
    const p = PALETTES[name].light;
    assert.ok(Math.abs(contrastRatio(p.ink, p.bg) - contrast(p.ink, p.bg)) < 1e-9, name);
  }
});

test('a top bar in its own colour is recognised as a band, a page-coloured one is not', () => {
  const bands = COLOR_THEMES.flatMap((name) => (['light', 'dark'] as const).filter((mode) => isHeadBand(PALETTES[name][mode])).map((mode) => `${name} ${mode}`));
  assert.deepEqual(bands, COLOR_THEMES.flatMap((name) => [`${name} light`, `${name} dark`]));
  assert.ok(!isHeadBand({ ...PALETTES.sea.light, head: PALETTES.sea.light.surface }));
});

test('the generated CSS covers every theme in light, dark and system', () => {
  const css = themeCss();
  for (const name of COLOR_THEMES) {
    assert.ok(css.includes(`[data-color-theme='${name}']`), `css missing ${name}`);
  }
  assert.ok(css.includes("prefers-color-scheme: dark"));
  assert.ok(css.includes('--accent-soft:'));
});

test('the top bar of every theme is readable, and its colours reach the CSS', () => {
  const css = themeCss();
  for (const name of COLOR_THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      const p = PALETTES[name][mode];
      assert.ok(contrast(p.headInk, p.head) >= 7, `${name} ${mode}: top bar text`);
    }
    assert.ok(css.includes(`--head:${PALETTES[name].light.head}`), `${name}: --head missing`);
  }
});

test('each theme fills its mastery squares in its own colours, darker (or at night brighter) as they fill', () => {
  const css = themeCss();
  const seen = new Set<string>();
  for (const name of COLOR_THEMES) {
    for (const mode of ['light', 'dark'] as const) {
      const r = MASTERY_RAMPS[name][mode];
      const steps = [r.notStarted, r.familiar, r.proficient].map(luminance);
      const ok = mode === 'light' ? steps[0] > steps[1] && steps[1] > steps[2] : steps[0] < steps[1] && steps[1] < steps[2];
      assert.ok(ok, `${name} ${mode}: squares do not fill in order`);
      assert.notEqual(r.attempted, r.familiar, `${name} ${mode}: Attempted and Familiar look the same`);
      // The crown and check stay visible on the filled tiles.
      assert.ok(contrast(r.mark, r.mastered) >= 3, `${name} ${mode}: crown on Mastered`);
      assert.ok(contrast(r.mark, r.proficient) >= 3, `${name} ${mode}: check on Proficient`);
      // A finished square must stand out from the page it sits on.
      assert.ok(contrast(r.mastered, PALETTES[name][mode].surface) >= 3, `${name} ${mode}: Mastered too faint`);
    }
    seen.add(MASTERY_RAMPS[name].light.proficient);
    assert.ok(css.includes(`--mastery-proficient:${MASTERY_RAMPS[name].light.proficient}`), `${name}: ramp not in CSS`);
    assert.ok(css.includes(`--mastery-mark:${MASTERY_RAMPS[name].dark.mark}`), `${name}: crown colour not in CSS`);
  }
  assert.equal(seen.size, COLOR_THEMES.length, 'two themes share their squares');
});
