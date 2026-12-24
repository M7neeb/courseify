import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Generated practice (drills) and the graph block and plotter.

const course = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

/** The answer to a "hosts in a /n network" problem shown on the page. */
async function hostsAnswer(page: Page): Promise<string> {
  const text = (await page.locator('.drill-prompt').innerText()).match(/\/(\d+)/)!;
  return String(2 ** (32 - Number(text[1])) - 2);
}

test('a drill in a lesson: wrong, a step, right, then the set result', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(course);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “New question kinds”.')).toBeVisible();
  await page.goto('./#/settings/new-kinds');
  await page.getByLabel(/^Lesson gating/).selectOption('free');
  await page.goto('./#/course/new-kinds/m1-l4');

  const drill = page.locator('.drill-block');
  await expect(drill.getByText('Hosts in a subnet')).toBeVisible();
  await expect(drill.getByText('Problem 1 of 2')).toBeVisible();
  const answer = drill.getByLabel('Your answer');
  await answer.fill('1');
  await drill.getByRole('button', { name: 'Check' }).click();
  await expect(drill.getByText('Not quite.', { exact: false })).toBeVisible();
  await drill.getByRole('button', { name: 'Show the first step' }).click();
  await expect(drill.locator('.drill-steps li')).toHaveCount(1);
  await expect(drill.locator('.drill-steps .katex')).toHaveCount(1);
  await answer.fill(await hostsAnswer(page));
  await answer.press('Enter');
  await expect(drill.getByText('Right. Next time without help.')).toBeVisible();
  await drill.getByRole('button', { name: 'Next problem' }).click();

  await expect(drill.getByText('Problem 2 of 2')).toBeVisible();
  await answer.fill(await hostsAnswer(page));
  await answer.press('Enter');
  await expect(drill.getByText('Right!')).toBeVisible();
  await drill.getByRole('button', { name: 'See the result' }).click();
  await expect(drill.getByText('1 of 2 right on the first try.')).toBeVisible();

  // The graph: sliders change the curve; dragging reads off a value.
  const graph = page.locator('.graph-block');
  const curve = graph.locator('path.graph-curve');
  const before = await curve.getAttribute('d');
  await graph.getByRole('slider', { name: /b = 0/ }).fill('3');
  await expect(graph.getByText('b = 3')).toBeVisible();
  expect(await curve.getAttribute('d')).not.toBe(before);
  const svg = graph.locator('svg.graph-svg');
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.5);
  await expect(graph.locator('.graph-readout strong')).toHaveText('f(2) = 7');
  await svg.focus();
  await page.keyboard.press('ArrowRight');
  await expect(graph.locator('.graph-readout strong')).toHaveText('f(2.1) = 7.41');
  expect(errors).toEqual([]);
});

test('the Drills page keeps a run and the best run, per level', async ({ page }) => {
  await page.goto('./#/drills');
  await page.getByRole('link', { name: /Hosts in a subnet/ }).click();
  await expect(page.getByRole('heading', { name: 'Hosts in a subnet' })).toBeVisible();
  await page.getByRole('button', { name: 'Hard' }).click();
  await expect(page.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 3; i++) {
    await page.getByLabel('Your answer').fill(await hostsAnswer(page));
    await page.getByLabel('Your answer').press('Enter');
    await expect(page.getByText('Right!')).toBeVisible();
    await page.getByRole('button', { name: 'Next problem' }).click();
  }
  await expect(page.getByText('Run: 3', { exact: true })).toBeVisible();
  await expect(page.getByText('Best run: 3')).toBeVisible();
  await page.getByRole('button', { name: 'Show the solution' }).click();
  await expect(page.getByText('The answer is', { exact: false })).toBeVisible();
  await expect(page.getByText('Run: 0', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText('Best run: 3')).toBeVisible();
  await expect(page.getByText('3 solved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hard' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('./#/drills');
  // Once under what was practised last, once on its shelf.
  await expect(page.getByRole('link', { name: /Hosts in a subnet/ })).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Practised last' })).toContainText('3 solved, best run 3');
});

test('the graph plotter draws typed functions with sliders', async ({ page }) => {
  await page.goto('./#/drills/graph');
  await expect(page.locator('path.graph-curve')).toHaveCount(2);
  await expect(page.getByRole('slider', { name: /a = 1/ })).toBeVisible();
  await page.getByLabel('g(x) =').fill('2x +');
  await expect(page.getByText("This can't be read yet", { exact: false })).toBeVisible();
  await expect(page.locator('path.graph-curve')).toHaveCount(1);
  await page.getByLabel('g(x) =').fill('kx - 1');
  await expect(page.locator('path.graph-curve')).toHaveCount(2);
  await expect(page.getByRole('slider', { name: /k = 1/ })).toBeVisible();
  // Five letters across the functions still draw, each with its own slider.
  await page.getByLabel('f(x) =').fill('a*x + b');
  await page.getByLabel('g(x) =').fill('c*x^2 + d + k');
  await expect(page.locator('path.graph-curve')).toHaveCount(2);
  await expect(page.getByText("This can't be read yet", { exact: false })).toHaveCount(0);
  await expect(page.getByRole('slider', { name: /k = 1/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/graph-plotter.png' });
});

test('a sync landing in the middle of a drill keeps the problem and what was typed', async ({ page }) => {
  await page.goto('./#/drills/subnet-hosts');
  const answer = page.getByLabel('Your answer');
  await expect(answer).toBeVisible();
  const prompt = await page.locator('.drill-prompt').innerText();
  await answer.fill('12');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('courseify:synced')));
  await page.waitForTimeout(300);
  await expect(page.locator('.drill-prompt')).toHaveText(prompt);
  await expect(answer).toHaveValue('12');
});

test('electrical drills: German writes decimal commas and takes them as an answer', async ({ page }) => {
  await page.goto('./#/drills');
  await expect(page.getByRole('heading', { name: 'Electronics' })).toBeVisible();
  await page.goto('./#/settings');
  await page.getByLabel('App language').selectOption('de');
  await page.goto('./#/drills/wire');
  await page.getByRole('button', { name: 'Leicht' }).click();
  const prompt = page.locator('.drill-prompt');
  await expect(prompt).toContainText('ρ = 0,0178');
  const text = await prompt.innerText();
  const [, length] = /(\d+) m lang/.exec(text)!;
  const [, area] = /von ([\d,]+) mm²/.exec(text)!;
  const ohms = (0.0178 * Number(length)) / Number(area.replace(',', '.'));
  await page.getByLabel('Deine Antwort').fill(`${ohms.toFixed(2).replace('.', ',')} Ω`);
  await page.getByRole('button', { name: 'Prüfen' }).click();
  await expect(page.locator('.drill-right')).toBeVisible();
  await expect(page.locator('.drill-steps .katex-error')).toHaveCount(0);
  await expect(page.locator('.drill-steps')).toContainText('0,0178');
});

test('resistor colours: read, pick the bands, and look one up', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/drills/resistor');
  const task = page.getByTestId('resistor-task');
  const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  const DIGITS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
  const bands = (await task.getAttribute('data-bands'))!.split(' ');
  const ohms = Number(DIGITS.indexOf(bands[0]!) + '' + DIGITS.indexOf(bands[1]!)) * 10 ** DIGITS.indexOf(bands[2]!);

  const answer = page.getByRole('textbox', { name: 'Your answer' });
  await answer.fill('lots');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText("That can't be read as a value.", { exact: false })).toBeVisible();
  await answer.fill(String(ohms));
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('Right!')).toBeVisible();
  await expect(page.getByText('Run: 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next problem' }).click();
  await expect(answer).toBeFocused();

  await page.getByRole('button', { name: 'Hard', exact: true }).click();
  const want = (await task.getAttribute('data-bands'))!.split(' ');
  for (const color of want) await page.getByRole('group', { name: /^Colours for/ }).getByRole('button', { name: color, exact: true }).click();
  expect(await noSideways()).toBe(true);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('Right!')).toBeVisible();
  await expect(page.getByText('Run: 1', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByTestId('resistor-value')).toHaveText('4.7 kΩ ± 5 %');
  await page.getByRole('button', { name: '5 bands' }).click();
  await expect(page.getByTestId('resistor-value')).toHaveText('47 kΩ ± 1 %');
  expect(await noSideways()).toBe(true);
});

test('business drills: listed in their own group, solved with a German comma, shown step by step', async ({ page }) => {
  await page.goto('./#/drills');
  await expect(page.getByRole('heading', { name: 'Business' })).toBeVisible();
  await page.getByRole('link', { name: /^VAT/ }).click();
  await expect(page.getByRole('heading', { name: 'VAT', level: 1 })).toBeVisible();
  const card = page.locator('.drill-card');
  const text = await card.locator('.drill-prompt').innerText();
  const [, net, rate] = /net price is (\d+)\s€, VAT is (\d+)\s%/.exec(text)!;
  const gross = (Number(net) * (100 + Number(rate))) / 100;
  await card.getByRole('textbox').fill(gross.toFixed(2).replace('.', ','));
  await card.getByRole('textbox').press('Enter');
  await expect(card).toHaveAttribute('data-state', 'right');
  await expect(card.locator('.katex').first()).toBeVisible();
  await expect(card.locator('.katex-error')).toHaveCount(0);
});

test('drills are found by search and by topic, and a coming test brings its own to the top', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 0, 12, 15));
  await page.goto('./#/home');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const at = '2027-01-01T10:00:00.000Z';
      const tx = open.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put([{ id: 't', kind: 'test', subject: 'Maths', text: 'Percentages', due: '2027-01-19', topics: [{ id: 'a', name: 'Fractions', hard: 2, known: 0 }], createdAt: at, changedAt: at }], 'tasks');
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.reload();
  await page.goto('./#/drills');
  await expect(page.getByRole('region', { name: 'For your test: Maths: Percentages' }).getByRole('link')).toHaveCount(2);

  await page.getByPlaceholder('Find a drill').fill('wireshark');
  await expect(page.locator('.drills-item')).toHaveCount(1);
  await page.getByPlaceholder('Find a drill').fill('zzz');
  await expect(page.getByText('No drill matches.')).toBeVisible();
  await page.getByPlaceholder('Find a drill').fill('');
  await page.getByRole('group', { name: 'Topics' }).getByRole('button', { name: 'Business' }).click();
  await expect(page.locator('.drills-item')).toHaveCount(6);
});

test('a mixed set asks ten problems, never the same kind twice in a row, and counts each for its drill', async ({ page }) => {
  await page.goto('./#/drills');
  await page.getByRole('link', { name: 'Business, mixed' }).click();
  await expect(page.getByRole('heading', { name: 'Business, mixed' })).toBeVisible();
  const kinds: string[] = [];
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByText(`Problem ${i} of 10`)).toBeVisible();
    kinds.push(await page.locator('.drill-count').nth(1).innerText());
    await page.getByRole('button', { name: 'Show the solution' }).click();
    await page.getByRole('button', { name: i < 10 ? 'Next problem' : 'See the result' }).click();
  }
  for (let i = 1; i < kinds.length; i++) expect(kinds[i]).not.toBe(kinds[i - 1]);
  await expect(page.getByRole('status').filter({ hasText: '0' })).toBeVisible();
  // An address that is no shelf is the list again.
  await page.goto('./#/drills/mix-nothing');
  await expect(page.getByPlaceholder('Find a drill')).toBeVisible();
});

test('the practice page leads on when nothing is due', async ({ page }) => {
  await page.goto('./#/review');
  await expect(page.getByRole('heading', { name: 'Practice', level: 1 })).toBeVisible();
  const more = page.getByRole('region', { name: 'More ways to practise' });
  await expect(more.getByRole('link')).toHaveCount(6);
  await more.getByRole('link', { name: /Drills/ }).click();
  await expect(page.getByPlaceholder('Find a drill')).toBeVisible();
});

test('a long shelf shows its first drills and the rest on demand, a search shows all that match', async ({ page }) => {
  await page.goto('./#/drills');
  const shelf = page.getByRole('region', { name: 'Networks' });
  await expect(shelf.locator('.drills-item')).toHaveCount(4);
  await shelf.getByRole('button', { name: /^\d+ more: Networks/ }).click();
  expect(await shelf.locator('.drills-item').count()).toBeGreaterThan(8);
  await expect(shelf.getByRole('button')).toHaveCount(0);
  await page.getByPlaceholder('Find a drill').fill('ipv6');
  await expect(page.locator('.drills-item')).toHaveCount(4);
});

test('physics drills: the topic stands in the row of topics, and a braking distance is worked out step by step', async ({ page }) => {
  await page.goto('./#/drills/in-physics');
  const chip = page.getByRole('group', { name: 'Topics' }).getByRole('button', { name: 'Physics', exact: true });
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  // On a phone the row is wider than the screen.
  await expect(chip).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: 'Physics, mixed' })).toBeVisible();
  await page.getByRole('link', { name: /^Speeding up and braking/ }).click();
  await page.getByRole('button', { name: 'Hard' }).click();
  const card = page.locator('.drill-card');
  const text = (await card.innerText()).replace(/\u00a0/g, ' ');
  const [, v, a] = /from (\d+) km\/h at (\d+) m\/s²/.exec(text)!;
  const s = (Number(v) / 3.6) ** 2 / (2 * Number(a));
  await card.getByRole('textbox').fill(`${s.toFixed(2)} m`);
  await card.getByRole('textbox').press('Enter');
  await expect(card).toHaveAttribute('data-state', 'right');
  await expect(card.locator('.katex-error')).toHaveCount(0);
});
