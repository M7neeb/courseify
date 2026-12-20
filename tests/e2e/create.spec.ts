import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));

test('the course builder turns its steps into an outline prompt, checked on the Review step', async ({ page, context, browserName }) => {
  await page.goto('./#/prompt');
  await expect(page.getByRole('heading', { name: 'Create a course' })).toBeVisible();

  await page.getByRole('button', { name: /Learn programming/ }).click();
  await page.locator('#create-topic').fill('Python basics');
  await page.locator('#create-subject').fill('IT');

  // Walk every step once with Next; the last one leads to the review.
  for (const step of ['Material', 'Languages', 'Structure', 'Practice', 'Extras']) {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByRole('button', { name: new RegExp(step) }).first()).toHaveAttribute('aria-current', 'step');
  }
  await page.getByRole('main').getByRole('button', { name: 'Review and copy' }).last().click();
  await expect(page.getByRole('button', { name: /Review/ }).first()).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('heading', { name: 'Your prompt is ready' })).toBeVisible();
  // Every answer is listed with a way back to its step.
  const answers = page.locator('.cf-answers');
  await expect(answers).toContainText('Python basics');
  await expect(answers.getByRole('button', { name: /Change/ })).toHaveCount(6);

  await page.locator('.cf-create-form').getByText('Show the prompt').click();
  const prompt = page.locator('.cf-create-form .cf-prompt-preview pre');
  await expect(prompt).toContainText('"id": "python-basics"');
  await expect(prompt).toContainText('Step 1: plan the course');

  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('.cf-copy-main').click();
    await expect(page.locator('.cf-copy-main')).toHaveText(/Copied/);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('"id": "python-basics"');
  }
});

test('Next waits for a topic, says why and puts the cursor in the field', async ({ page }) => {
  await page.goto('./#/prompt');
  const topic = page.locator('#create-topic');
  await expect(topic).toHaveValue('');
  // Nothing is marked before the learner tries to move on.
  await expect(page.locator('.cf-field-issue')).toHaveCount(0);

  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Give the course a topic/);
  await expect(topic).toHaveAttribute('aria-invalid', 'true');
  await expect(topic).toBeFocused();
  await expect(page.getByRole('button', { name: /Goal/ })).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('button', { name: /Goal/ })).toContainText('needs an answer');

  await topic.fill('Bruchrechnung');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('button', { name: /Material/ })).toHaveAttribute('aria-current', 'step');
});

test('the review lists what is missing, and Fix leads straight to it', async ({ page }) => {
  await page.goto('./#/prompt');
  // Jumping ahead is allowed; the review then names what is missing.
  await page.getByRole('button', { name: /Review/ }).first().click();
  await expect(page.getByRole('heading', { name: 'One answer is still missing' })).toBeVisible();
  await expect(page.locator('.cf-copy-main')).toHaveCount(0);
  const issue = page.locator('.cf-issues li.error').filter({ hasText: 'Give the course a topic' });
  await expect(issue).toBeVisible();

  await issue.getByRole('button', { name: 'Fix' }).click();
  await expect(page.locator('#create-topic')).toBeFocused();
  await page.locator('#create-topic').fill('Photosynthesis');

  // "I paste my notes" with nothing pasted stops on the material step.
  await page.getByRole('button', { name: /Material/ }).click();
  await page.getByLabel('I paste my notes here').check();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Paste your notes/);
  await expect(page.locator('#create-material')).toBeFocused();
  await page.locator('#create-material').fill('Plants turn light into sugar.');

  await page.getByRole('button', { name: /Review/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Your prompt is ready' })).toBeVisible();
  await expect(page.locator('.cf-issues li.error')).toHaveCount(0);
});

test('when the browser refuses to copy, the prompt is shown selected for copying by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) }, configurable: true });
    document.execCommand = () => false;
  });
  await page.goto('./#/prompt');
  await page.locator('#create-topic').fill('Vectors');
  await page.getByRole('button', { name: /Material/ }).click();
  await page.getByLabel('No material, use general knowledge').check();
  await page.getByRole('button', { name: /Review/ }).first().click();
  await page.locator('.cf-copy-main').click();

  await expect(page.locator('.cf-create-form').getByRole('alert')).toContainText('did not let the app copy');
  const fallback = page.locator('.cf-copy-fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback).toBeFocused();
  expect(await fallback.inputValue()).toContain('"id": "vectors"');
  expect(await fallback.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)).toBeGreaterThan(100);
});

test('answers are kept after a reload, and Start over clears them', async ({ page }) => {
  await page.goto('./#/prompt');
  await page.locator('#create-topic').fill('Kitchen chemistry');
  await page.getByRole('button', { name: /Understand a topic/ }).click();
  await page.reload();
  await expect(page.locator('#create-topic')).toHaveValue('Kitchen chemistry');
  await expect(page.getByRole('button', { name: /Understand a topic/ })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: /Review/ }).first().click();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByRole('button', { name: /Goal/ })).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('#create-topic')).toHaveValue('');
  await page.reload();
  await expect(page.locator('#create-topic')).toHaveValue('');
});

test('continue a course lists a prompt for every unit and the final exam', async ({ page }) => {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Networking basics”.')).toBeVisible();

  await page.goto('./#/prompt');
  await page.getByRole('button', { name: 'Continue a course' }).click();
  const units = page.locator('.cf-unit-prompts li');
  await expect(units.first()).toContainText('Unit 1: How computers talk');
  await expect(units.first()).toContainText('Written');
  await expect(page.locator('.cf-unit-prompts')).toContainText('Final exam');
});

test('Improve copies a prompt that carries the written unit and asks to keep its ids', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard reading needs Chromium');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Networking basics”.')).toBeVisible();

  await page.goto('./#/prompt');
  await page.getByRole('button', { name: 'Continue a course' }).click();
  // Located by place, since its name changes to "Copied".
  const improve = page.locator('.cf-unit-prompts li').first().locator('.cf-unit-prompt-actions button').nth(1);
  await expect(improve).toHaveText('Improve');
  await improve.click();
  await expect(improve).toHaveText('Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Keep EVERY existing id exactly as it is');
  expect(copied).toContain('"courseId": "networking-basics"');
  expect(copied).toContain('"module": {');
});

test('importing an outline shows its empty units and leads to the prompt for the first one', async ({ page }) => {
  const outline = {
    schemaVersion: 2,
    id: 'tides',
    title: 'Tides',
    modules: [
      { id: 'm1', title: 'Why the sea rises', lessons: [{ id: 'm1-l1', title: 'The moon', blocks: [] }] },
      { id: 'm2', title: 'Reading a tide table', lessons: [{ id: 'm2-l1', title: 'High and low water', blocks: [] }] }
    ]
  };
  await page.goto('./#/import');
  await page.locator('textarea').first().fill(JSON.stringify(outline));
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Import', exact: true }).click();

  const units = page.getByRole('list', { name: 'Units of the course' }).getByRole('listitem');
  await expect(units).toHaveCount(2);
  await expect(units.first()).toContainText('Why the sea rises');
  await expect(units.first()).toContainText('Not written yet');

  await page.getByRole('button', { name: 'Get the prompt for unit 1' }).click();
  await expect(page.getByRole('button', { name: 'Continue a course' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.cf-unit-prompts li').first()).toContainText('Unit 1: Why the sea rises');
});

test('the explanation style is chosen on Structure, listed on the review and kept after a reload', async ({ page }) => {
  await page.goto('./#/prompt');
  await page.locator('#create-topic').fill('Photosynthesis');
  await page.getByRole('button', { name: /Structure/ }).first().click();
  const styles = page.getByRole('group', { name: 'How lessons explain' });
  await expect(styles.getByRole('radio')).toHaveCount(4);
  await expect(styles.getByRole('radio', { name: /Step by step/ })).toBeChecked();
  await styles.getByText('Drawings first').click();
  await expect(styles.getByRole('radio', { name: /Drawings first/ })).toBeChecked();

  await page.getByRole('button', { name: /Review/ }).first().click();
  await expect(page.locator('.cf-answers')).toContainText('Drawings first');
  await page.reload();
  await page.getByRole('button', { name: /Structure/ }).first().click();
  await expect(page.getByRole('group', { name: 'How lessons explain' }).getByRole('radio', { name: /Drawings first/ })).toBeChecked();
});
