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
  // The precision measured by scripts/simulate-iq.ts.
  await expect(page.getByRole('heading', { name: 'How precise it is' })).toBeVisible();
  await expect(page.getByText(/about ±9 points/)).toBeVisible();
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

async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((v) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}

async function savedTabSwitches(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('iq');
          get.onsuccess = () => done(get.result.attempts[0].flags.tabSwitches);
          get.onerror = () => fail(get.error);
        };
      })
  );
}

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
  await span.getByLabel('Digits in the same order').fill('0');
  await span.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('iq-explain')).toBeVisible();
  await page.getByRole('button', { name: 'Start the real rounds' }).click();
}

const SPANS = [
  { kind: 'digitForward', show: 'Show the digits', field: 'Digits in the same order' },
  { kind: 'digitSpan', show: 'Show the digits', field: 'Digits in reverse order' },
  { kind: 'spatialSpan', show: 'Show the squares', field: '' },
  { kind: 'letterNumber', show: 'Show digits and letters', field: 'Digits first, then letters' }
];

/** Ends a span task by giving two wrong answers at the first length. */
async function failSpan(page: Page, { kind, show, field }: (typeof SPANS)[number]) {
  const span = page.getByTestId('iq-span');
  await expect(span).toHaveAttribute('data-kind', kind);
  await span.getByRole('button', { name: show }).click();
  for (let k = 0; k < 2; k++) {
    if (field) await span.getByLabel(field).fill('0');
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
  await expect(counter(page)).toHaveText('Puzzle 1 of 15');
  await puzzle.getByTestId('iq-option').first().click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 15');
  await expect(page.getByTestId('iq-explain')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /back/i })).toHaveCount(0);
  // The tab bar steps aside while the test runs.
  await expect(page.locator('.cf-tabbar')).toHaveCount(0);
});

test('a countdown shows near the end and a puzzle left to run out moves on', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await expect(counter(page)).toHaveText('Puzzle 1 of 15');
  await expect(page.getByTestId('iq-countdown')).toBeVisible({ timeout: 5000 });
  await expect(counter(page)).toHaveText('Puzzle 2 of 15', { timeout: 5000 });
});

test('Skip moves on', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 15');
});

test('after a reload the test continues at the next puzzle', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await page.getByTestId('iq-option').first().click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 15');
  await page.reload();
  // Puzzle 2 was on screen when the page closed: it counts as skipped and isn't shown again.
  await expect(counter(page)).toHaveText('Puzzle 3 of 15');
  await page.goto('./#/tests/iq');
  await expect(page.getByText('You can continue at part 1 of 5')).toBeVisible();
  await page.getByRole('link', { name: 'Continue the test' }).click();
  await expect(counter(page)).toHaveText('Puzzle 4 of 15');
});

test('the pause between parts names the next part', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await skipPart(page);
  await expect(page.getByTestId('iq-pause')).toContainText('Part 1 of 5 done');
  await expect(page.getByTestId('iq-pause')).toContainText('Next: Numbers, about 12 minutes');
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
  await failSpan(page, SPANS[0]!);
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

test('a memory round left open by a reload counts as missed', async ({ page }) => {
  await startTest(page);
  for (let part = 0; part < 3; part++) {
    await doPractice(page);
    await skipPart(page);
    await page.getByRole('button', { name: /Go on to part/ }).click();
  }
  await doMemoryPractice(page);
  const span = page.getByTestId('iq-span');
  await expect(span).toHaveAttribute('data-trial', '0');
  await span.getByRole('button', { name: 'Show the digits' }).click();
  await expect(span.getByLabel('Digits in the same order')).toBeVisible();
  await page.reload();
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
      for (const task of SPANS) await failSpan(page, task);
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
  expect([...seen].sort()).toEqual(['analogy', 'balance', 'cubeNet', 'fold', 'grid', 'numberGrid', 'overlay', 'rotation', 'series', 'steps', 'vocab']);
});

// ---------- Results ----------
// Attempts are built here with the app's own state machine and written into its database, so each
// case (under 16, a warning, a retake, a test stopped early) is exact.

import { readFileSync } from 'node:fs';
import { answer, answerSpan, currentItemId, currentSpanKind, finishPractice, noteTabSwitch, showItem, startAttempt, type AgeBand, type IqAttempt } from '../../src/core/iq/attempt.ts';
import { decodeKey } from '../../src/core/iq/key.ts';
import { expectedReply } from '../../src/core/iq/memory.ts';
import { makeRng } from '../../src/core/iq/rng.ts';
import type { BankItem } from '../../src/core/iq/types.ts';

const bank: BankItem[] = JSON.parse(readFileSync(new URL('../../src/assets/iq/bank.json', import.meta.url), 'utf8'));
const DAY = 86_400_000;

/** Plays an attempt: every third puzzle wrong, span rounds right until length 5, through `parts` parts. A perfect run gets everything right. */
function played(opts: { age?: AgeBand; parts?: number; seed?: number; start?: number; tabSwitches?: number; perfect?: boolean; lang?: 'en' | 'de' } = {}): IqAttempt {
  const { age = '25-39', parts = 5, seed = 1, start = Date.UTC(2026, 11, 1), tabSwitches = 0, perfect = false, lang = 'en' } = opts;
  let t = start;
  let a = startAttempt(bank, lang, age, new Set(), makeRng(seed), new Date(t));
  let n = 0;
  while (a.current && a.partOrder.indexOf(a.current.part) < parts) {
    const part = a.current.part;
    a = finishPractice(a, part);
    if (part === 'memory') {
      const kind = currentSpanKind(a)!;
      const span = a.spans[kind]!;
      const shown = Array.from({ length: span.length }, (_, i) => i);
      a = answerSpan(a, bank, shown, perfect || span.length < 5 ? expectedReply(kind, shown) : [], (t += 5000));
      continue;
    }
    const id = currentItemId(a)!;
    const item = bank.find((i) => i.id === id)!;
    a = showItem(a, id, (t += 1000));
    const right = decodeKey(id, item.key);
    a = answer(a, bank, !perfect && n++ % 3 === 2 ? (right + 1) % item.options.length : right, (t += 12_000));
  }
  for (let k = 0; k < tabSwitches; k++) a = noteTabSwitch(a);
  return a;
}

const store = (page: Page, attempts: IqAttempt[]) =>
  page.evaluate(
    (record) =>
      new Promise<void>((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(record, 'iq');
          tx.oncomplete = () => done();
          tx.onerror = () => fail(tx.error);
        };
      }),
    { attempts, seen: [] }
  );

async function seed(page: Page, attempts: IqAttempt[]) {
  await page.goto('./#/tests');
  await expect(page.getByRole('heading', { level: 1, name: 'Tests' })).toBeVisible();
  await store(page, attempts);
  // The page read the empty record when it opened; load it again with the seeded one.
  await page.reload();
}

const result = (page: Page) => page.getByTestId('iq-result');

test('a finished test opens its result: IQ with range, percentile, curve, label and five parts', async ({ page }) => {
  const a = played();
  await seed(page, [a]);
  await page.goto(`./#/tests/iq/result/${a.id}`);
  const r = result(page);
  await expect(r.getByTestId('iq-overall')).toContainText(/About \d+/);
  await expect(r.getByTestId('iq-overall')).toContainText(/likely between \d+ and \d+/);
  await expect(r).toContainText(/Higher than about \d+% of people/);
  await expect(r.getByTestId('iq-curve').locator('[data-mark="score"]')).toHaveCount(1);
  await expect(r.getByTestId('iq-curve').locator('[data-mark="range"]')).toHaveCount(1);
  await expect(r.getByTestId('iq-label')).not.toBeEmpty();
  await expect(r.getByTestId('iq-part')).toHaveCount(5);
  for (const row of await r.getByTestId('iq-part').all()) await expect(row).toContainText(/\d+/);
  await expect(r).toContainText('not a clinical result');
  await expect(r.getByTestId('iq-standouts')).not.toBeEmpty();
  await expect(r).toContainText('about two out of three right is normal');
  // Nothing on the page gives away a puzzle or its answer.
  await expect(page.getByTestId('iq-puzzle')).toHaveCount(0);
  await expect(page.getByTestId('iq-option')).toHaveCount(0);
});

test('finishing the last part leads to the result', async ({ page }) => {
  const a = played({ parts: 4 });
  // Leave the words part with one puzzle to go.
  let last = finishPractice(a, 'words');
  while (last.current!.index < 14) last = answer(last, bank, 0, 0);
  await seed(page, [last]);
  await page.addInitScript(() => ((window as unknown as { __iqFast: boolean }).__iqFast = true));
  await page.goto('./#/tests/iq/run');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByTestId('iq-done')).toBeVisible();
  await page.getByRole('link', { name: 'See your result' }).click();
  await expect(page).toHaveURL(new RegExp(`#/tests/iq/result/${a.id}$`));
  await expect(result(page).getByTestId('iq-overall')).toBeVisible();
});

test('a test stopped after three parts shows those parts on the Tests page', async ({ page }) => {
  await seed(page, [played({ parts: 3 })]);
  await page.goto('./#/tests');
  const card = page.getByTestId('iq-card');
  await expect(card.getByTestId('iq-part')).toHaveCount(3);
  await expect(card).toContainText('Finish the remaining parts for your overall IQ.');
});

test('a top score on the Tests page gives its range only as far as the test measures', async ({ page }) => {
  await seed(page, [played({ perfect: true })]);
  await page.goto('./#/tests');
  const card = page.getByTestId('iq-card');
  await expect(card).toContainText('IQ above 140');
  await expect(card).toContainText(/likely \d+ or higher/);
  await expect(card).not.toContainText('between');
});

test('a part that is clearly weaker than the rest is named', async ({ page }) => {
  let a = played({ parts: 4, perfect: true });
  while (a.current) {
    const item = bank.find((i) => i.id === currentItemId(a))!;
    a = answer(a, bank, (decodeKey(item.id, item.key) + 1) % item.options.length, 0);
  }
  await seed(page, [a]);
  await page.goto(`./#/tests/iq/result/${a.id}`);
  await expect(result(page).getByTestId('iq-standouts')).toContainText('Weaker than your own average: Words.');
});

test('a test begun before puzzles adjusted goes on with its own puzzles', async ({ page }) => {
  const a = startAttempt(bank, 'en', '25-39', new Set(), makeRng(1), new Date(Date.UTC(2026, 11, 1)));
  const old = Object.fromEntries(
    (['reasoning', 'numbers', 'spatial', 'words'] as const).map((part) => [
      part,
      { practice: a.form.parts[part].practice, items: bank.filter((i) => i.part === part && !i.practice && (i.lang ?? 'en') === 'en').slice(0, 11).map((i) => i.id) }
    ])
  ) as IqAttempt['form']['parts'];
  await seed(page, [finishPractice({ ...a, form: { parts: old } }, 'reasoning')]);
  await page.goto('./#/tests/iq/run');
  await expect(counter(page)).toHaveText('Puzzle 1 of 11');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(counter(page)).toHaveText('Puzzle 2 of 11');
});

test('under 16 the result shows right answers per part and no IQ', async ({ page }) => {
  const a = played({ age: 'under16' });
  await seed(page, [a]);
  await page.goto(`./#/tests/iq/result/${a.id}`);
  const r = result(page);
  await expect(r.getByTestId('iq-part')).toHaveCount(5);
  await expect(r.getByTestId('iq-part').first()).toContainText(/\d+ of 15 right, (mostly|medium)/);
  await expect(r.getByTestId('iq-overall')).toHaveCount(0);
  await expect(r.getByTestId('iq-curve')).toHaveCount(0);
  await expect(r).not.toContainText('IQ ');
});

test('an under-16 attempt stays practice; a later adult attempt becomes the main result', async ({ page }) => {
  const young = played({ age: 'under16' });
  await seed(page, [young]);
  await page.goto('./#/tests');
  await expect(page.getByTestId('iq-card')).toContainText('December 1, 2026');
  const adult = played({ seed: 2, start: Date.UTC(2026, 11, 1) + 3 * DAY });
  await seed(page, [young, adult]);
  await page.goto(`./#/tests/iq/result/${adult.id}`);
  await expect(result(page).getByRole('heading', { level: 1 })).toHaveText('Your result');
  await page.goto('./#/tests');
  await expect(page.getByTestId('iq-card')).toContainText('December 4, 2026: IQ');
});

test('only leaving the test and coming back counts as a switch, not closing the app', async ({ page }) => {
  await startTest(page);
  await doPractice(page);
  await expect(page.getByTestId('iq-puzzle')).toBeVisible();
  // Hidden with no return is what closing the app or the browser looks like.
  for (let k = 0; k < 3; k++) await setVisibility(page, 'hidden');
  await page.waitForTimeout(200);
  expect(await savedTabSwitches(page)).toBe(0);
  await setVisibility(page, 'visible');
  await expect.poll(() => savedTabSwitches(page)).toBe(1);
  await setVisibility(page, 'visible');
  await page.waitForTimeout(200);
  expect(await savedTabSwitches(page)).toBe(1);
});

test('a test with many tab switches carries a warning', async ({ page }) => {
  const a = played({ tabSwitches: 3 });
  await seed(page, [a]);
  await page.goto(`./#/tests/iq/result/${a.id}`);
  await expect(result(page)).toContainText('may not reflect your true ability');
});

test('a second finished test is practice; the first stays the main result', async ({ page }) => {
  const first = played({ seed: 1 });
  const second = played({ seed: 2, start: Date.UTC(2026, 11, 1) + 3 * DAY });
  await seed(page, [second, first]);
  await page.goto(`./#/tests/iq/result/${second.id}`);
  await expect(result(page).getByRole('heading', { level: 1 })).toHaveText('Practice attempt');
  await page.goto(`./#/tests/iq/result/${first.id}`);
  await expect(result(page).getByRole('heading', { level: 1 })).toHaveText('Your result');
  await page.goto('./#/tests');
  await expect(page.getByTestId('iq-card')).toContainText('December 1, 2026');
  await expect(page.getByTestId('iq-history').getByText('Practice')).toHaveCount(1);
});

test('two finished tests also give one score together', async ({ page }) => {
  const first = played({ seed: 1 });
  await seed(page, [first]);
  await expect(page.getByTestId('iq-together')).toHaveCount(0);
  const second = played({ seed: 2, start: Date.UTC(2026, 11, 1) + 3 * DAY });
  await seed(page, [first, second]);
  const both = page.getByTestId('iq-together');
  await expect(both).toContainText('From 2 tests');
  await expect(both).toContainText(/IQ \d+, likely between \d+ and \d+/);
  await page.goto(`./#/tests/iq/result/${second.id}`);
  await expect(result(page).getByTestId('iq-together')).toContainText('From 2 tests');
});

test('a result that sync brings in shows up at once and is not written over', async ({ page }) => {
  const mine = played({ parts: 1, seed: 3 });
  const other = played({ seed: 4, start: Date.UTC(2026, 11, 2) });
  await seed(page, [mine]);
  await expect(page.getByTestId('iq-card')).toContainText('not finished');
  await store(page, [mine, other]);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('courseify:synced')));
  await expect(page.getByTestId('iq-card')).toContainText('Your result from');
  // Going on with the open test saves again; the synced result has to survive that.
  await page.goto('./#/tests/iq/run');
  await page.getByRole('button', { name: 'Try the practice puzzle' }).click();
  await page.getByTestId('iq-option').first().click();
  await page.getByRole('button', { name: 'Start the real puzzles' }).click();
  await expect(counter(page)).toBeVisible();
  await page.goto('./#/tests');
  await page.reload();
  await expect(page.getByTestId('iq-card')).toContainText('Your result from');
});

test('a test started in German asks its word puzzles in German, whatever the app language', async ({ page }) => {
  const open = finishPractice(played({ parts: 4, seed: 5, lang: 'de' }), 'words');
  await seed(page, [open]);
  await page.goto('./#/tests/iq/run');
  await expect(page.getByTestId('iq-puzzle').getByRole('heading')).toHaveText(/^Welches Wort/);
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
});

test('sharing sends the IQ with its range, and only after a tap', async ({ page }) => {
  await page.addInitScript(() => {
    const sent: string[] = [];
    (window as unknown as { __sent: string[] }).__sent = sent;
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { text: string }) => void sent.push(d.text) });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => void sent.push(s) } });
  });
  const a = played();
  await seed(page, [a]);
  await page.goto(`./#/tests/iq/result/${a.id}`);
  await expect(result(page).getByTestId('iq-overall')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __sent: string[] }).__sent)).toEqual([]);
  await page.getByRole('button', { name: 'Share result' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sent: string[] }).__sent.length)).toBe(1);
  const text = await page.evaluate(() => (window as unknown as { __sent: string[] }).__sent[0]);
  expect(text).toMatch(/about \d+, likely between \d+ and \d+/);
});

test('the result still opens after switching the app language', async ({ page }) => {
  const a = played();
  await seed(page, [a]);
  await page.goto('./#/settings');
  await page.getByLabel('App language').selectOption('de');
  await page.goto(`./#/tests/iq/result/${a.id}`);
  await expect(result(page).getByRole('heading', { level: 1 })).toHaveText('Dein Ergebnis');
  await expect(result(page).getByTestId('iq-part')).toHaveCount(5);
});

// ---------- The Tests tab ----------

for (const lang of ['en', 'de'] as const) {
  test(`six tabs fit a 320 px phone in ${lang === 'en' ? 'English' : 'German'}, Tests lit on its pages`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    if (lang === 'de') {
      await page.goto('./#/settings');
      await page.getByLabel('App language').selectOption('de');
    }
    await page.goto('./#/home');
    const bar = page.locator('nav.cf-tabbar');
    const links = bar.getByRole('link');
    await expect(links).toHaveCount(6);
    for (const link of await links.all()) await expect(link).toBeInViewport();
    const cut = await bar.locator('.cf-tab-label').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent));
    expect(cut).toEqual([]);
    const tests = bar.getByRole('link', { name: 'Tests' });
    await tests.click();
    await expect(page).toHaveURL(/#\/tests$/);
    for (const hash of ['#/tests', '#/tests/iq', '#/tests/iq/about']) {
      await page.goto('./' + hash);
      await expect(tests, hash).toHaveAttribute('aria-current', 'page');
    }
  });
}

test('the sidebar on a computer links to Tests', async ({ page, isMobile }) => {
  test.skip(isMobile, 'computer only');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('./#/home');
  const link = page.locator('.cf-learner-nav').getByRole('link', { name: 'Tests' });
  await link.click();
  await expect(page).toHaveURL(/#\/tests$/);
  await expect(link).toHaveAttribute('aria-current', 'page');
});
