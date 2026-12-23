import { test, expect, type Page } from '@playwright/test';

// The speed test and the personality questionnaire.

const narrow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('speed: practice says right or wrong, a run is scored and the best one is kept', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as { __iqFast: boolean }).__iqFast = true));
  await page.goto('./#/tests');
  await page.getByTestId('speed-card').getByRole('link').click();
  await page.getByRole('link', { name: 'Start the test' }).click();
  await page.getByRole('button', { name: 'Practise four rows' }).click();
  const row = page.getByTestId('speed-row');
  for (let n = 0; n < 4; n++) {
    const hit = (await row.getAttribute('data-hit')) === 'true';
    // The second one is answered wrong on purpose.
    await page.getByRole('button', { name: hit === (n !== 1) ? 'Yes' : 'No', exact: true }).click();
    await expect(page.getByTestId('speed-verdict')).toContainText(n === 1 ? 'Not quite' : 'Right.');
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('speed-left')).toContainText('seconds left');
  for (let n = 0; n < 5; n++) await page.keyboard.press((await row.getAttribute('data-hit')) === 'true' ? 'ArrowRight' : 'ArrowLeft');
  await page.keyboard.press((await row.getAttribute('data-hit')) === 'true' ? 'ArrowLeft' : 'ArrowRight');
  await expect(page).toHaveURL(/#\/tests\/speed\/result\//, { timeout: 10_000 });
  await expect(page.getByTestId('speed-score')).toHaveText('4');
  await expect(page.getByText('5 right, 1 wrong')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('speed-score')).toHaveText('4');

  // A second run without answers leaves the best one standing.
  await page.getByRole('link', { name: 'Take the test again' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('speed-score')).toHaveText('0', { timeout: 10_000 });
  await expect(page.getByText(/Your best: 4 points/)).toBeVisible();
  await page.goto('./#/tests');
  await expect(page.getByTestId('speed-card')).toContainText('Your best: 4 points');
});

test('speed: leaving the app during a run throws it away', async ({ page }) => {
  await page.goto('./#/tests/speed/run');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('speed-row')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('heading', { name: 'This run was interrupted' })).toBeVisible();
  await page.goto('./#/tests/speed');
  await expect(page.getByRole('heading', { name: 'Your runs' })).toHaveCount(0);
});

/** The answers of the open questionnaire that are in the database. */
const saved = (page: Page, test: 'personality' | 'interests') =>
  page.evaluate(
    (key) =>
      new Promise<number[]>((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('iq');
          get.onsuccess = () => done(get.result[key][0].answers.filter((a: number | null) => a !== null));
          get.onerror = () => fail(get.error);
        };
      }),
    test
  );

async function answerPage(page: Page, value: number, count = 10) {
  const sets = page.locator('fieldset.cf-scale');
  await expect(sets).toHaveCount(count);
  for (let i = 0; i < count; i++) await sets.nth(i).getByRole('radio').nth(value - 1).check();
}

test('personality: gaps are pointed out, answers survive a reload, the result adds up', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/tests');
  await page.getByTestId('personality-card').getByRole('link').click();
  expect(await narrow(page)).toBe(true);
  await page.getByRole('link', { name: 'Start the test' }).click();
  await page.locator('fieldset.cf-scale').first().getByRole('radio').nth(3).check();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('alert')).toContainText('still need an answer');
  await expect(page.locator('fieldset.cf-scale.open')).toHaveCount(9);
  await answerPage(page, 4);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByTestId('rate-page')).toHaveText('Page 2 of 5');
  await page.locator('fieldset.cf-scale').first().getByRole('radio').nth(1).check();
  await expect.poll(async () => (await saved(page, 'personality')).length).toBe(11);
  await page.reload();
  await expect(page.getByTestId('rate-page')).toHaveText('Page 2 of 5');
  await expect(page.locator('fieldset.cf-scale').first().getByRole('radio').nth(1)).toBeChecked();
  await page.getByRole('button', { name: 'Page before' }).click();
  await expect(page.locator('fieldset.cf-scale').nth(9).getByRole('radio').nth(3)).toBeChecked();
  await page.getByRole('button', { name: 'Next page' }).click();
  for (let p = 2; p <= 5; p++) {
    await expect(page.getByTestId('rate-page')).toHaveText(`Page ${p} of 5`);
    await answerPage(page, 4);
    await page.getByRole('button', { name: p < 5 ? 'Next page' : 'See your result' }).click();
  }
  await expect(page).toHaveURL(/#\/tests\/personality\/result\//);
  // All fours: a trait with k of 10 statements reversed averages (4 * (10 - k) + 2 * k) / 10.
  await expect(page.getByTestId('big5-trait')).toHaveText([/Extraversion.*3\.0 of 5/, /Agreeableness.*3\.2 of 5/, /Conscientiousness.*3\.2 of 5/, /Emotional stability.*2\.4 of 5/, /Openness.*3\.4 of 5/]);
  await expect(page.getByText(/almost every statement the same answer/)).toBeVisible();
  // Such a run isn't compared with anyone.
  await expect(page.getByText(/of 100 people/)).toHaveCount(0);
  expect(await narrow(page)).toBe(true);
  await page.goto('./#/tests');
  await page.getByTestId('personality-card').getByRole('link', { name: /Your result from/ }).click();
  await expect(page.getByTestId('big5-trait')).toHaveCount(5);
});

test('interests: the strongest areas are named, compared, and kept', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/tests');
  await page.getByTestId('interests-card').getByRole('link').click();
  expect(await narrow(page)).toBe(true);
  await page.getByRole('link', { name: 'Start the test' }).click();
  // Two activities per area on each page: practical comes 1st and 7th, social 4th and 10th.
  const sets = page.locator('fieldset.cf-scale');
  const rate = (i: number, value: number) => sets.nth(i).getByRole('radio').nth(value - 1).check();
  for (let p = 1; p <= 4; p++) {
    await expect(page.getByTestId('rate-page')).toHaveText(`Page ${p} of 4`);
    await answerPage(page, 2, 12);
    await rate(0, 5);
    await rate(6, 5);
    await rate(3, 4);
    await rate(9, 5);
    if (p === 2) {
      await expect.poll(async () => (await saved(page, 'interests'))[21]).toBe(5);
      await page.reload();
      await expect(page.getByTestId('rate-page')).toHaveText('Page 3 of 4');
      await page.getByRole('button', { name: 'Page before' }).click();
      await expect(sets.first().getByRole('radio').nth(4)).toBeChecked();
    }
    await page.getByRole('button', { name: p < 4 ? 'Next page' : 'See your result' }).click();
  }
  await expect(page.getByTestId('interests-top')).toHaveText('What you like most: Practical.');
  const areas = page.getByTestId('interests-area');
  await expect(areas).toHaveCount(6);
  await expect(areas.nth(0)).toContainText('5.0 of 5');
  await expect(areas.nth(0)).toContainText('Higher than about 99 of 100 people');
  await expect(areas.nth(1)).toContainText(/Social.*4\.5 of 5/);
  expect(await narrow(page)).toBe(true);
  await page.goto('./#/tests');
  await page.getByTestId('interests-card').getByRole('link', { name: /Your result from/ }).click();
  await expect(page.getByTestId('interests-top')).toBeVisible();
});

test('personality: a varied run says how it compares', async ({ page }) => {
  await page.goto('./#/tests/personality/run');
  for (let p = 1; p <= 5; p++) {
    await expect(page.getByTestId('rate-page')).toHaveText(`Page ${p} of 5`);
    await answerPage(page, p === 1 ? 5 : 3);
    await page.getByRole('button', { name: p < 5 ? 'Next page' : 'See your result' }).click();
  }
  await expect(page.getByTestId('big5-trait')).toHaveCount(5);
  await expect(page.getByText(/Higher than about \d+ of 100 people/)).toHaveCount(5);
});

test('a restored backup brings the test results with it', async ({ page }) => {
  const backup = {
    kind: 'course-app-backup',
    schemaVersion: 3,
    exportedAt: '2026-12-21T10:00:00.000Z',
    courses: [],
    drills: { ohm: { solved: 12, best: 5 } },
    iq: { attempts: [], seen: [], speed: [{ id: 's1', at: '2026-12-21T10:00:00.000Z', right: 47, wrong: 1 }] }
  };
  await page.goto('./#/import');
  await page.getByLabel('Or paste it here').fill(JSON.stringify(backup));
  await page.getByRole('button', { name: 'Check' }).click();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('main')).toContainText(/restored/i);
  await page.goto('./#/tests/speed');
  await expect(page.getByRole('main')).toContainText('46 points');
  await page.goto('./#/drills/ohm');
  await expect(page.getByRole('main')).toContainText('Best run: 5');
});

test('typing speed: copy eight sentences, see the speed, and keep it after closing the app', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/tests/typing/run');
  await page.getByRole('radio', { name: 'Keyboard' }).check();
  await page.getByRole('button', { name: 'Start' }).click();
  const field = page.getByRole('textbox', { name: 'Type this sentence' });
  for (let i = 1; i <= 8; i++) {
    await expect(page.getByText(`Sentence ${i} of 8`)).toBeVisible();
    await expect(field).toBeFocused();
    const text = await page.getByTestId('typing-target').innerText();
    if (i === 1) {
      await field.press('x');
      await expect(page.getByRole('button', { name: 'Next sentence' })).toBeDisabled();
      await field.press('Backspace');
    }
    await field.pressSequentially(text, { delay: 5 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    if (i % 2) await field.press('Enter');
    else await page.getByRole('button', { name: i < 8 ? 'Next sentence' : 'See the result' }).click();
  }
  await expect(page.getByText('0% mistakes left in the text')).toBeVisible();
  await expect(page.getByText(/Faster than about \d+ of 100/)).toBeVisible();
  await expect(page.getByText('168,000 people', { exact: false })).toBeVisible();
  const speed = await page.getByTestId('typing-score').innerText();
  await page.goto('./#/tests');
  await page.reload();
  await expect(page.getByTestId('typing-card')).toContainText(`Keyboard: ${speed} words a minute`);
});

test('reaction time: two rounds, an early tap repeats the try, the result is saved', async ({ page }) => {
  await page.addInitScript(() => ((window as unknown as { __iqFast: boolean }).__iqFast = true));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/tests/reaction/run');
  const field = page.getByTestId('react');
  const tapDot = async (side: 'middle' | 'left' | 'right') => {
    const box = (await field.boundingBox())!;
    await page.waitForTimeout(180);
    await page.mouse.click(box.x + box.width * (side === 'left' ? 0.25 : side === 'right' ? 0.75 : 0.5), box.y + box.height / 2);
  };
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Warming up')).toBeVisible();
  await field.click();
  await expect(page.getByText('Too early. Wait for the dot.')).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await expect(field).toHaveAttribute('data-dot', 'middle');
    await tapDot('middle');
    if (i < 3) await expect(page.getByText(/^\d+ ms$/)).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'Round 2: pick the side' })).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < 5; i++) {
    await expect(field).toHaveAttribute('data-dot', /left|right/);
    const side = (await field.getAttribute('data-dot')) as 'left' | 'right';
    await tapDot(i === 2 ? (side === 'left' ? 'right' : 'left') : side);
    if (i === 2) await expect(page.getByText('That was the other side.')).toBeVisible();
  }
  await expect(page.getByText('You tapped the wrong side once.')).toBeVisible();
  const ms = Number(await page.getByTestId('reaction-score').innerText());
  expect(ms).toBeGreaterThan(110);
  await page.goto('./#/tests');
  await page.reload();
  await expect(page.getByTestId('reaction-card')).toContainText(`Your best: ${ms} ms`);
});

test('how sure are you: a paused run goes on, the result compares both numbers and shows the answers', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/tests/sure');
  await page.getByRole('link', { name: 'Start the test' }).click();
  const question = page.getByRole('heading', { level: 1 });
  const answers = page.getByRole('group', { name: 'Answers' }).getByRole('button');
  const sure = page.getByRole('group', { name: 'How sure are you?' });
  await expect(sure.getByRole('button', { name: '100 %' })).toBeDisabled();
  // The question stays readable while the buttons wait for an answer.
  await expect(sure).toHaveCSS('opacity', '1');
  const asked: string[] = [];
  for (let i = 0; i < 10; i++) {
    asked.push(await question.innerText());
    await answers.first().click();
    await sure.getByRole('button', { name: '50 %' }).click();
    await expect(page.getByText(`${i + 2} of 30`)).toBeVisible();
  }
  // One step back asks the same question again.
  await page.getByRole('button', { name: 'Back to the last question' }).click();
  await expect(question).toHaveText(asked[9]!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.goto('./#/tests/sure');
  await page.reload();
  await page.getByRole('link', { name: 'Carry on (9 of 30)' }).click();
  await expect(question).toHaveText(asked[9]!);
  for (let i = 9; i < 30; i++) {
    await expect(page.getByText(`${i + 1} of 30`)).toBeVisible();
    await answers.first().click();
    await sure.getByRole('button', { name: i < 20 ? '50 %' : '100 %' }).click();
  }
  await expect(page.getByText(/On average you were 67 % sure, and \d+ % of your answers were right/)).toBeVisible();
  await expect(page.locator('.cf-sure-levels li')).toHaveCount(2);
  await expect(page.locator('.cf-sure-facts li')).toHaveCount(30);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.reload();
  await expect(page.locator('.cf-sure-levels li')).toHaveCount(2);

  // The next run starts fresh, with questions that were not asked yet.
  await page.getByRole('link', { name: 'Take the test again' }).click();
  await expect(page.getByText('1 of 30')).toBeVisible();
  expect(asked).not.toContain(await question.innerText());
  await page.goto('./#/tests');
  await expect(page.getByTestId('sure-card')).toContainText('On average you were 67 % sure');
});
