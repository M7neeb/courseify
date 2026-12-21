import { test, expect } from '@playwright/test';

// The Tests pages: the hub with the IQ test card, the test's intro with the age question, and the
// About page.

test('the Tests hub lists the IQ test', async ({ page }) => {
  await page.goto('./#/tests');
  await expect(page.getByRole('heading', { level: 1, name: 'Tests' })).toBeVisible();
  const card = page.getByTestId('iq-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('5 parts');
  await card.getByRole('link', { name: /IQ test/ }).click();
  await expect(page).toHaveURL(/#\/tests\/iq$/);
});

test('the intro asks for an age band before the test can start', async ({ page }) => {
  await page.goto('./#/tests/iq');
  await expect(page.getByRole('heading', { level: 1, name: 'IQ test' })).toBeVisible();
  const age = page.getByLabel('Your age');
  await expect(age).toBeVisible();
  const start = page.getByRole('button', { name: 'Start the test' });
  await expect(start).toBeDisabled();
  await age.selectOption('25-39');
  await expect(start).toBeEnabled();
});

test('About this test opens from the intro and names its sources', async ({ page }) => {
  await page.goto('./#/tests/iq');
  await page.getByRole('link', { name: 'About this test' }).click();
  await expect(page).toHaveURL(/#\/tests\/iq\/about$/);
  await expect(page.getByRole('heading', { level: 1, name: 'About this test' })).toBeVisible();
  await expect(page.getByText(/Carpenter, Just and Shell/)).toBeVisible();
});

test('the Tests pages fit a 320 px phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const hash of ['#/tests', '#/tests/iq', '#/tests/iq/about']) {
    await page.goto('./' + hash);
    await expect(page.locator('h1')).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(wide, hash).toBe(false);
  }
});

test('the Tests pages carry their own area mark', async ({ page }) => {
  await page.goto('./#/tests');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.area)).toBe('tests');
  await page.goto('./#/home');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBeNull();
});

// Taking the test. `__iqFast` shortens the time limits to 3 s and shows each memory item for 100 ms,
// and puts the memory sequence on the screen as data so the test can answer it.

type Page = import('@playwright/test').Page;

async function startTest(page: Page, age = '25-39') {
  await page.addInitScript(() => ((window as unknown as { __iqFast: boolean }).__iqFast = true));
  await page.goto('./#/tests/iq');
  await page.getByLabel('Your age').selectOption(age);
  await page.getByRole('button', { name: 'Start the test' }).click();
  await expect(page).toHaveURL(/#\/tests\/iq\/run$/);
}

/** From a part's intro: the practice puzzle, its explanation, then on to the real puzzles. */
async function doPractice(page: Page) {
  await page.getByRole('button', { name: 'Try the practice puzzle' }).click();
  const practice = page.getByTestId('iq-puzzle');
  await expect(practice).toHaveAttribute('data-practice', 'true');
  await practice.getByTestId('iq-option').first().click();
  await expect(page.getByTestId('iq-explain')).toBeVisible();
  await page.getByRole('button', { name: 'Start the real puzzles' }).click();
}

const counter = (page: Page) => page.getByTestId('iq-counter');

/** Skips every puzzle left in a part and stops on the pause screen. */
async function skipPart(page: Page, seen?: Set<string>) {
  const pause = page.getByTestId('iq-pause');
  for (;;) {
    const puzzle = page.getByTestId('iq-puzzle');
    await expect(puzzle.or(pause)).toBeVisible();
    if (await pause.isVisible()) return;
    seen?.add((await puzzle.getAttribute('data-type'))!);
    const before = await counter(page).textContent();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(counter(page).or(pause)).not.toHaveText(before!);
  }
}

/** The memory part's practice round: two digits, answered wrong, then the explanation. */
async function doMemoryPractice(page: Page) {
  await page.getByRole('button', { name: 'Try a practice round' }).click();
  const span = page.getByTestId('iq-span');
  await span.getByRole('button', { name: 'Show the digits' }).click();
  await span.getByLabel('Digits in reverse order').fill('0');
  await span.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('iq-explain')).toBeVisible();
  await page.getByRole('button', { name: 'Start the real rounds' }).click();
}

/** Ends a span task by giving two wrong answers at the first length. */
async function failSpan(page: Page, kind: 'digitSpan' | 'spatialSpan') {
  const span = page.getByTestId('iq-span');
  await expect(span).toHaveAttribute('data-kind', kind);
  await span.getByRole('button', { name: kind === 'digitSpan' ? 'Show the digits' : 'Show the squares' }).click();
  for (let k = 0; k < 2; k++) {
    if (kind === 'digitSpan') await span.getByLabel('Digits in reverse order').fill('0');
    else await span.getByTestId('iq-cell').nth(15).click();
    await span.getByRole('button', { name: 'Done' }).click();
    if (k === 0) await expect(span).toHaveAttribute('data-trial', '1');
  }
}

test('a part starts with an explained practice puzzle, then real puzzles with no feedback', async ({ page }) => {
  await startTest(page);
  await expect(page.getByRole('heading', { name: 'Reasoning' })).toBeVisible();
  await expect(page.getByText('Part 1 of 5')).toBeVisible();
  await doPractice(page);
  const puzzle = page.getByTestId('iq-puzzle');
  await expect(puzzle).toHaveAttribute('data-practice', 'false');
  await expect(counter(page)).toHaveText('Puzzle 1 of 11');
  await puzzle.getByTestId('iq-option').first().click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 11');
  await expect(page.getByTestId('iq-explain')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /back/i })).toHaveCount(0);
  // The tab bar steps aside while the test runs.
  await expect(page.locator('.cf-tabbar')).toHaveCount(0);
});

test('a countdown shows near the end and a puzzle left to run out moves on', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await expect(counter(page)).toHaveText('Puzzle 1 of 11');
  await expect(page.getByTestId('iq-countdown')).toBeVisible({ timeout: 5000 });
  await expect(counter(page)).toHaveText('Puzzle 2 of 11', { timeout: 5000 });
});

test('Skip moves on', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 11');
});

test('after a reload the test continues at the next puzzle', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await page.getByTestId('iq-option').first().click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 11');
  await page.reload();
  // Puzzle 2 was on screen when the page closed: it counts as skipped and isn't shown again.
  await expect(counter(page)).toHaveText('Puzzle 3 of 11');
  await page.goto('./#/tests/iq');
  await expect(page.getByText('You can continue at part 1 of 5')).toBeVisible();
  await page.getByRole('link', { name: 'Continue the test' }).click();
  await expect(counter(page)).toHaveText('Puzzle 4 of 11');
});

test('the pause between parts names the next part', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await skipPart(page);
  await expect(page.getByTestId('iq-pause')).toContainText('Part 1 of 5 done');
  await expect(page.getByTestId('iq-pause')).toContainText('Next: Numbers, about 10 minutes');
  await page.getByRole('button', { name: 'Go on to part 2' }).click();
  await expect(page.getByRole('heading', { name: 'Numbers' })).toBeVisible();
});

test('the memory part takes digits and squares in reverse order', async ({ page }) => {
  await startTest(page);
  for (let part = 0; part < 3; part++) {
    await doPractice(page);
    await skipPart(page);
    await page.getByRole('button', { name: /Go on to part/ }).click();
  }
  await expect(page.getByRole('heading', { name: 'Memory' })).toBeVisible();
  await doMemoryPractice(page);
  const span = page.getByTestId('iq-span');
  await expect(span).toHaveAttribute('data-kind', 'digitSpan');
  await span.getByRole('button', { name: 'Show the digits' }).click();
  const input = span.getByLabel('Digits in reverse order');
  await expect(input).toBeVisible();
  const seq = (await span.getAttribute('data-seq'))!.split(',');
  await input.fill([...seq].reverse().join(''));
  await span.getByRole('button', { name: 'Done' }).click();
  await expect(span).toHaveAttribute('data-trial', '1');
  await expect(span).not.toHaveAttribute('data-seq', seq.join(','));
  // Two misses at one length end the digit task (here at length 4), then the squares start.
  for (let k = 0; k < 3; k++) {
    await input.fill('0');
    await span.getByRole('button', { name: 'Done' }).click();
    if (k < 2) await expect(span).toHaveAttribute('data-trial', String(k + 2));
  }
  await expect(span).toHaveAttribute('data-trial', '0');
  await expect(span).toHaveAttribute('data-kind', 'spatialSpan');
  await span.getByRole('button', { name: 'Show the squares' }).click();
  await expect(span.getByTestId('iq-cell').first()).toBeEnabled();
  const cells = (await span.getAttribute('data-seq'))!.split(',').map(Number);
  for (const c of [...cells].reverse()) await span.getByTestId('iq-cell').nth(c).click();
  await expect(span).toHaveAttribute('data-trial', '1');
});

test('every puzzle type fits a 320 px phone with options big enough to tap', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  await startTest(page);
  const seen = new Set<string>();
  const check = async () => {
    const puzzle = page.getByTestId('iq-puzzle');
    await expect(puzzle).toBeVisible();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(wide, await puzzle.getAttribute('data-type')).toBe(false);
    for (const box of await puzzle.getByTestId('iq-option').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  };
  for (let part = 0; part < 5; part++) {
    const heading = await page.getByRole('heading', { level: 1 }).textContent();
    if (heading === 'Memory') {
      await doMemoryPractice(page);
      await failSpan(page, 'digitSpan');
      await failSpan(page, 'spatialSpan');
    } else {
      await page.getByRole('button', { name: 'Try the practice puzzle' }).click();
      await check();
      await page.getByTestId('iq-option').first().click();
      await page.getByRole('button', { name: 'Start the real puzzles' }).click();
      for (;;) {
        const pause = page.getByTestId('iq-pause');
        const puzzle = page.getByTestId('iq-puzzle');
        await expect(puzzle.or(pause).or(page.getByTestId('iq-done'))).toBeVisible();
        if (!(await puzzle.isVisible())) break;
        const type = (await puzzle.getAttribute('data-type'))!;
        if (!seen.has(type)) {
          seen.add(type);
          await check();
        }
        const before = await counter(page).textContent();
        await page.getByRole('button', { name: 'Skip' }).click();
        await expect(counter(page).or(pause).or(page.getByTestId('iq-done'))).not.toHaveText(before!);
      }
    }
    if (part < 4) await page.getByRole('button', { name: /Go on to part/ }).click();
  }
  expect([...seen].sort()).toEqual(['analogy', 'balance', 'cubeNet', 'grid', 'odd', 'rotation', 'series', 'vocab']);
});
