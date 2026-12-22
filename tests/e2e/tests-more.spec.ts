import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeKey } from '../../src/core/iq/key.ts';
import type { BankItem } from '../../src/core/iq/types.ts';

// The smaller tests next to the IQ test: short, figures, spatial and memory. They share the IQ
// test's screens, so this covers what differs: which puzzles come, their texts, and their results.

const bank: BankItem[] = JSON.parse(readFileSync(new URL('../../src/assets/iq/bank.json', import.meta.url), 'utf8'));

async function start(page: Page, id: string) {
  await page.addInitScript(() => ((window as unknown as { __iqFast: boolean }).__iqFast = true));
  await page.goto(`./#/tests/${id}`);
  await page.getByLabel('Your age').selectOption('25-39');
  await page.getByRole('button', { name: 'Start the test' }).click();
  await expect(page).toHaveURL(new RegExp(`#/tests/${id}/run$`));
}

async function practice(page: Page) {
  await page.getByRole('button', { name: 'Try the practice puzzle' }).click();
  await page.getByTestId('iq-puzzle').getByTestId('iq-option').first().click();
  await page.getByRole('button', { name: 'Start the real puzzles' }).click();
}

/** Skips puzzles until something else shows; gives back the kinds seen. */
async function skipAll(page: Page): Promise<Set<string>> {
  const kinds = new Set<string>();
  const counter = page.getByTestId('iq-counter');
  const after = page.getByRole('button', { name: 'Try the practice puzzle' }).or(page.getByRole('link', { name: 'See your result' }));
  for (;;) {
    await expect(page.getByTestId('iq-puzzle').or(after)).toBeVisible();
    if (await after.isVisible()) return kinds;
    kinds.add((await page.getByTestId('iq-puzzle').getAttribute('data-type'))!);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(wide).toBe(false);
    const before = await counter.textContent();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(counter.or(after)).not.toHaveText(before!);
  }
}

test('the Tests page lists all five tests, each with its own page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [id, name] of [['iq', 'IQ test'], ['short', 'Short IQ test'], ['figures', 'Figure reasoning'], ['spatial', 'Spatial test'], ['memory', 'Memory test']]) {
    await page.goto('./#/tests');
    await page.getByTestId(`${id}-card`).getByRole('link', { name }).click();
    await expect(page).toHaveURL(new RegExp(`#/tests/${id}$`));
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), id).toBe(false);
  }
});

test('figure reasoning: 18 puzzles of four kinds, then a result by kind', async ({ page }) => {
  await start(page, 'figures');
  await expect(page.getByRole('heading', { name: 'Figure reasoning' })).toBeVisible();
  await expect(page.getByText(/Part 1 of/)).toHaveCount(0);
  await practice(page);
  await expect(page.getByTestId('iq-counter')).toHaveText('Puzzle 1 of 18');
  expect([...(await skipAll(page))].sort()).toEqual(['grid', 'odd', 'overlay', 'steps']);
  await page.getByRole('link', { name: 'See your result' }).click();
  await expect(page).toHaveURL(/#\/tests\/figures\/result\//);
  await expect(page.getByText('On the IQ scale')).toBeVisible();
  await expect(page.getByTestId('iq-kind')).toHaveText([/Pattern grids.*0 of 6/, /Odd one out.*0 of 2/, /Line overlays.*0 of 5/, /Moving shapes.*0 of 5/]);
  await page.goto('./#/tests');
  await expect(page.getByTestId('figures-card')).toContainText('Your result from');
  await expect(page.getByTestId('iq-card')).not.toContainText('Your result from');
});

test('spatial: a folded sheet can be answered, and leaving keeps the place', async ({ page }) => {
  await start(page, 'spatial');
  await practice(page);
  const puzzle = page.getByTestId('iq-puzzle');
  const counter = page.getByTestId('iq-counter');
  while ((await puzzle.getAttribute('data-type')) !== 'fold') {
    const before = await counter.textContent();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(counter).not.toHaveText(before!);
  }
  const at = Number((await counter.textContent())!.match(/\d+/)![0]);
  await expect(puzzle.getByTestId('iq-option')).toHaveCount(6);
  await expect(puzzle.getByText('Punch', { exact: true })).toBeVisible();
  await puzzle.getByTestId('iq-option').first().click();
  await expect(counter).toHaveText(`Puzzle ${at + 1} of 18`);
  await page.goto('./#/tests');
  await expect(page.getByTestId('spatial-card')).toContainText('You can continue where you stopped');
});

test('short: four parts with no break between them, one IQ at the end', async ({ page }) => {
  await start(page, 'short');
  for (const [n, name, total] of [[1, 'Reasoning', 5], [2, 'Numbers', 4], [3, 'Spatial', 4], [4, 'Words', 3]] as const) {
    await expect(page.getByText(`Part ${n} of 4`)).toBeVisible();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await practice(page);
    await expect(page.getByTestId('iq-counter')).toHaveText(`Puzzle 1 of ${total}`);
    await skipAll(page);
  }
  await page.getByRole('link', { name: 'See your result' }).click();
  await expect(page.getByTestId('iq-kind')).toHaveCount(8);
  await expect(page.getByText(/16 puzzles give a rough picture/)).toBeVisible();
});

test('memory: forward, reversed, squares and sorted letters, with the longest rows at the end', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, 'memory');
  await page.getByRole('button', { name: 'Try a practice round' }).click();
  const span = page.getByTestId('iq-span');
  const read = async () => (await span.getAttribute('data-seq'))!.split(',').map(Number);
  const label = (v: number) => (v < 10 ? String(v) : String.fromCharCode(55 + v));
  const show = () => span.getByRole('button', { name: /^Show/ }).click();
  await show();
  await page.getByLabel('Digits in the same order').fill('0');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('iq-explain')).toContainText('In the same order that is');
  await page.getByRole('button', { name: 'Start the real rounds' }).click();

  const done = page.getByRole('link', { name: 'See your result' });
  const tasks = [
    ['digitForward', 'Digits in the same order', (s: number[]) => s],
    ['digitSpan', 'Digits in reverse order', (s: number[]) => [...s].reverse()],
    ['letterNumber', 'Digits first, then letters', (s: number[]) => [...s].sort((a, b) => a - b)]
  ] as const;
  // In each typed task two rows right, then two misses.
  const typed = async ([kind, field, order]: (typeof tasks)[number]) => {
    for (let n = 0; n < 4; n++) {
      await expect(span).toHaveAttribute('data-kind', kind);
      await expect(span).toHaveAttribute('data-trial', String(n));
      // Only a task's first round waits for a tap; the rest start on their own.
      if (n === 0) await show();
      await page.getByLabel(field).fill(n < 2 ? order(await read()).map(label).join('').toLowerCase() : '0');
      await page.getByRole('button', { name: 'Done' }).click();
    }
  };
  await typed(tasks[0]);
  await typed(tasks[1]);
  // The squares go back in reverse, so tapping them in the order shown misses.
  for (let n = 0; n < 2; n++) {
    await expect(span).toHaveAttribute('data-kind', 'spatialSpan');
    await expect(span).toHaveAttribute('data-trial', String(n));
    if (n === 0) await show();
    await expect(page.getByTestId('iq-cell').first()).toBeEnabled();
    for (const v of await read()) await page.getByTestId('iq-cell').nth(v).click();
  }
  await typed(tasks[2]);
  await done.click();
  await expect(page.getByTestId('iq-kind')).toHaveText([/same order.*4 in a row/, /Digits, reversed.*3 in a row/, /Squares, reversed.*none/, /sorted.*2 in a row/]);
});

test('the practice pick marks the stored answer of the practice puzzle', async ({ page }) => {
  await start(page, 'figures');
  await page.getByRole('button', { name: 'Try the practice puzzle' }).click();
  const item = bank.find((i) => i.id === 'grid-p')!;
  await page.getByTestId('iq-option').first().click();
  await expect(page.getByTestId('iq-option').nth(decodeKey(item.id, item.key))).toHaveClass(/right/);
});

test('a tap on Show between two rounds does not show the row twice', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#/tests/memory');
  await page.getByLabel('Your age').selectOption('25-39');
  await page.getByRole('button', { name: 'Start the test' }).click();
  await page.getByRole('button', { name: 'Try a practice round' }).click();
  const round = async (field = page.getByLabel('Digits in the same order')) => {
    await page.getByRole('button', { name: 'Show the digits' }).click();
    await page.clock.runFor(10_000);
    await expect(field).toBeEnabled();
    await field.fill('1');
    await page.getByRole('button', { name: 'Done' }).click();
  };
  await round();
  await page.getByRole('button', { name: 'Start the real rounds' }).click();
  await round();
  // The next round is about to start on its own; the tap starts it now. Every digit lights up once.
  await page.evaluate(() => {
    const w = window as unknown as { lit: number };
    w.lit = 0;
    let last = '';
    new MutationObserver(() => {
      const now = document.querySelector('.cf-iq-digit')?.textContent ?? '';
      if (now && now !== last) w.lit++;
      last = now;
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Show the digits' }).click();
  for (let n = 0; n < 70; n++) await page.clock.runFor(100);
  await expect(page.getByLabel('Digits in the same order')).toBeEnabled();
  expect(await page.evaluate(() => (window as unknown as { lit: number }).lit)).toBe(4);
});
