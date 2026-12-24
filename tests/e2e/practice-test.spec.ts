import { expect, test, type Page } from '@playwright/test';

const at = '2027-01-01T10:00:00.000Z';
const card = (front: string, back: string) => ({ id: `c-${front}`, front, back, deck: 'Electronics', createdAt: at, changedAt: at });

async function start(page: Page, records: Record<string, unknown>) {
  await page.clock.install({ time: new Date(2027, 0, 12, 15) });
  await page.goto('./#/home');
  await expect(page.getByRole('main')).toBeVisible();
  await page.evaluate(
    (records) =>
      new Promise<void>((done) => {
        const open = indexedDB.open('course-app');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          for (const [key, value] of Object.entries(records)) tx.objectStore('kv').put(value, key);
          tx.oncomplete = () => (open.result.close(), done());
        };
      }),
    records
  );
  await page.goto('./#/homework/plan/t1');
  await page.reload();
}
const topic = (id: string, name: string, known: number) => ({ id, name, hard: 2, known });
const school = (topics: unknown[]) => ({ id: 't1', kind: 'test', subject: 'Electronics', text: 'Circuits', due: '2027-01-22', topics, createdAt: at, changedAt: at });

/** Hands in a value for whatever is asked. */
async function answer(page: Page, text: string) {
  const question = page.locator('.question');
  const box = question.locator('textarea, input[type="text"]').first();
  if (await box.count()) await box.fill(text);
  else await question.locator('.options .option').first().click();
  await page.getByRole('button', { name: /^(Check|Save answer|Save)/ }).click();
}

test('a practice test asks about every topic, is marked, and moves the plan', async ({ page }) => {
  await start(page, { tasks: [school([topic('a', 'Coulomb force', 2), topic('b', 'Zebra crossing', 1)])], ownCards: [card('Coulomb force', 'pull between charges'), card('Coulomb', 'unit of charge')] });
  const steps = page.getByTestId('plan-step');
  await page.getByRole('link', { name: 'Take a practice test' }).click();
  await expect(page.getByTestId('paper-topic')).toHaveCount(2);
  await expect(page.getByTestId('paper-topic').first()).toContainText('Cards: Electronics');
  await expect(page.getByTestId('paper-topic').last()).toContainText('Nothing on this in Courseify');
  await expect(page.getByText('2 questions,')).toBeVisible();
  await page.getByRole('button', { name: 'Start the test' }).click();

  await expect(page.locator('.quiz-progress')).toContainText('Question 1 of 2');
  await expect(page.getByRole('timer')).toBeVisible();
  await answer(page, 'pull between charges');
  await expect(page.locator('.quiz-progress')).toContainText('Question 2 of 2');
  await answer(page, 'Stripes on a road');

  // The card was right word for word, so it is marked already and can be changed.
  const own = page.getByTestId('self-mark');
  await expect(own).toHaveCount(2);
  await expect(own.first()).toContainText('pull between charges');
  await expect(own.first().getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'See the result' })).toBeDisabled();
  await own.last().getByRole('button', { name: 'Partly' }).click();
  await page.getByRole('button', { name: 'See the result' }).click();

  await expect(page.getByTestId('paper-score')).toContainText('3');
  await expect(page.getByTestId('paper-score')).toContainText('1.5 of 2 points, 75%');
  await expect(page.getByTestId('paper-part').first()).toContainText('Zebra crossing');
  await page.getByRole('button', { name: 'See the new plan' }).click();
  await expect(page.getByTestId('trial')).toHaveText(/1\.5 of 2 right.*75%/);
  await expect(steps.filter({ hasText: 'Coulomb force' }).first()).toContainText('done');
  await page.reload();
  await expect(page.getByTestId('trial')).toHaveCount(1);

  // A second one is measured against the first.
  await page.getByRole('link', { name: 'Take a practice test' }).click();
  await page.getByRole('button', { name: 'Start the test' }).click();
  // No help from the chat while the test is being written.
  await expect(page.getByRole('button', { name: 'Ask a question', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Hand in' }).click();
  await expect(page.getByRole('button', { name: 'Ask a question', exact: true })).toBeVisible();
  await expect(page.getByTestId('paper-score')).toContainText('Last time: 75%');
  await expect(page.getByTestId('paper-score').locator('strong')).toHaveText('6');
  await expect(page.getByTestId('paper-part').filter({ hasText: 'Coulomb' })).toContainText('Set from "Mostly" to "A little"');
});

const question = (id: string) => ({ id, kind: 'multiple-choice', prompt: `Question ${id}`, options: ['Right', 'Wrong'], answer: 0, explanation: 'Because.' });
const course = {
  schemaVersion: 2, kind: 'course', id: 'circuits', title: 'Circuits', description: 'd', subject: 'Electronics', language: 'en', version: '1.0',
  modules: [{ id: 'm', title: 'Basics', lessons: [{ id: 'coil', title: 'Induction', blocks: [{ id: 'q', type: 'quiz', questions: [1, 2, 3, 4].map((n) => question(`coil-${n}`)) }] }, { id: 'other', title: 'Diodes', blocks: [{ id: 'q2', type: 'quiz', questions: [question('diode-1')] }] }] }]
};

test('questions from the courses and drills are marked by the app, and the course learns from them', async ({ page }) => {
  await start(page, { tasks: [school([topic('a', 'Induction', 1), topic('b', "Ohm's law", 1)])] });
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Circuits”.')).toBeVisible();
  // The steps in the plan lead to what there is to learn them with.
  await page.goto('./#/homework/plan/t1');
  await expect(page.getByTestId('plan-step').first().getByRole('link', { name: 'Induction' })).toHaveAttribute('href', '#/course/circuits/coil');

  await page.getByRole('link', { name: 'Take a practice test' }).click();
  await page.getByRole('button', { name: 'Start the test' }).click();
  await expect(page.locator('.quiz-progress')).toContainText('Question 1 of 8');
  // One right, one wrong, and no word about it until the end.
  for (const pick of ['Right', 'Wrong']) {
    await page.locator('.options .option').filter({ hasText: pick }).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
  }
  await expect(page.locator('.quiz-progress')).toContainText('Question 3 of 8');
  // Time is up: it hands itself in, and what was missed is explained underneath.
  await page.clock.fastForward(60 * 60_000);
  await expect(page.getByTestId('paper-score')).toContainText('1 of 8 points, 13%');
  await expect(page.getByTestId('paper-part').first()).toContainText("Drill: Ohm's law");
  await expect(page.getByTestId('paper-part').last().getByRole('link', { name: 'Induction' })).toBeVisible();
  await expect(page.locator('.results-mistakes > li')).toHaveCount(7);
  await expect(page.locator('.exam-grade')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Diodes');
  const saved = await page.evaluate(() => new Promise<{ skills: Record<string, unknown>; mistakes: unknown[] }>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const get = open.result.transaction('mastery').objectStore('mastery').get('circuits');
      get.onsuccess = () => (open.result.close(), done(get.result));
    };
  }));
  expect(Object.keys(saved.skills)).toEqual(['coil']);
  expect(saved.mistakes).toHaveLength(2);
});

test('formulas are set in the list of mistakes, and a German answer has its comma', async ({ page }) => {
  await start(page, { settings: { uiLanguage: 'de', questionLanguage: 'de' }, tasks: [school([topic('a', 'Bruchrechnung', 1), topic('b', 'Umsatzsteuer', 1)])] });
  await page.getByRole('link', { name: 'Probetest schreiben' }).click();
  await page.getByRole('button', { name: 'Test starten' }).click();
  await expect(page.locator('.question .katex').first()).toBeVisible();
  await page.getByRole('button', { name: 'Abgeben' }).click();
  const list = page.locator('.results-mistakes');
  await expect(list.locator('.mistake-prompt .katex').first()).toBeVisible();
  await expect(list).not.toContainText('$$');
  for (const line of await list.locator('.mistake-correct').allInnerTexts()) expect(line).not.toMatch(/\d\.\d/);
});

test('topics can be left out, and a subject marked in points gets points', async ({ page }) => {
  await start(page, {
    tasks: [school([topic('a', 'Coulomb force', 1), topic('b', 'Zebra crossing', 1)])],
    ownCards: [card('Coulomb force', 'pull')],
    marks: [{ id: 'm', subject: 'Electronics', name: 'x', value: 9, scale: 'points', weight: 1, date: '2026-12-01', createdAt: at, changedAt: at }]
  });
  await page.getByRole('link', { name: 'Take a practice test' }).click();
  await page.getByRole('checkbox', { name: 'Zebra crossing' }).uncheck();
  await expect(page.getByText('1 question,')).toBeVisible();
  await page.getByRole('button', { name: 'Start the test' }).click();
  await answer(page, 'pull');
  await page.getByRole('button', { name: 'See the result' }).click();
  await expect(page.getByTestId('paper-score').locator('strong')).toHaveText('15');
  // The topic that was left out keeps its rating.
  await page.getByRole('button', { name: 'See the new plan' }).click();
  await expect(page.getByTestId('topic').last().getByLabel('A little')).toBeChecked();
});

test('it fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page, { tasks: [school([topic('a', 'Ohmsches Gesetz', 1), topic('b', 'Donaudampfschifffahrtsgesellschaftskapitän', 1)])] });
  await page.getByRole('link', { name: 'Take a practice test' }).click();
  const fits = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await fits();
  await page.getByRole('button', { name: 'Start the test' }).click();
  await expect(page.locator('.quiz-progress')).toBeVisible();
  // Every question of the paper, whichever were drawn.
  for (let i = 0; i < 8; i++) {
    await fits();
    const skip = page.getByRole('button', { name: 'Skip', exact: true });
    if (!(await skip.isVisible())) break;
    await skip.click();
  }
  await fits();
  const handIn = page.getByRole('button', { name: 'Hand in' });
  if (await handIn.isVisible()) await handIn.click();
  await expect(page.getByTestId('paper-score')).toBeVisible();
  await fits();
  // Which numbers were drawn is chance: with a formula far too wide the page keeps its width as well.
  const formulas = page.locator('.quiz-results .katex-display');
  await expect(formulas.first()).toBeAttached();
  await formulas.evaluateAll((all) => all.forEach((el) => ((el.firstElementChild as HTMLElement).style.cssText = 'display: inline-block; width: 700px')));
  await fits();
});

test('two solutions count in any order, however they are joined', async ({ page }) => {
  await start(page, { tasks: [{ ...school([topic('q', 'Quadratic equations', 1)]), subject: 'Maths' }] });
  await page.goto('./#/homework/test/t1');
  await expect(page.getByText(/^8 questions/)).toBeVisible();
  await page.getByRole('button', { name: 'Start the test' }).click();
  for (let i = 0; i < 8; i++) {
    // Reads the equation back out of the formula and solves it.
    const shown = (await page.locator('.question math').first().textContent())!.replace(/\s/g, '').replaceAll('\u2212', '-');
    const [, a, b, c] = /^(-?\d*)x2(?:([+-]\d*)x)?(?:([+-]\d+))?=0/.exec(shown)!;
    const n = (s: string | undefined, empty: number) => (s === undefined ? empty : s === '' || s === '+' ? 1 : s === '-' ? -1 : Number(s));
    const [A, B, C] = [n(a, 1), n(b, 0), n(c, 0)];
    const root = Math.sqrt(B * B - 4 * A * C);
    const [x, y] = [(-B + root) / (2 * A), (-B - root) / (2 * A)];
    const given = x === y ? `${x}` : [`${Math.max(x, y)}; ${Math.min(x, y)}`, `${Math.min(x, y)} and ${Math.max(x, y)}`, `x1 = ${x}, x2 = ${y}`][i % 3]!;
    await answer(page, given);
  }
  // Everything is marked by the app, so it hands itself in.
  await expect(page.getByTestId('paper-score')).toContainText('8 of 8 points');
});
