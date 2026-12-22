import { test, expect, type Page } from '@playwright/test';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

async function add(page: Page, text: string, subject: string, due: string, kind: 'Homework' | 'Test' = 'Homework') {
  await page.getByRole('radio', { name: kind }).check();
  await page.getByLabel(kind === 'Test' ? 'What is it about?' : 'What do you have to do?', { exact: false }).fill(text);
  await page.getByRole('combobox', { name: 'Subject' }).fill(subject);
  await page.getByLabel(kind === 'Test' ? 'On' : 'Due', { exact: true }).fill(due);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByTestId('task').filter({ hasText: text })).toBeVisible();
}

test('homework: sorted by day, late after its day, ticked off from Home, still there after reopening', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/homework');
  // Tomorrow is filled in.
  await expect(page.getByLabel('Due', { exact: true })).toHaveValue('2026-12-15');
  await add(page, 'Read chapter 4', 'English', '2026-12-18');
  await add(page, 'Page 43', 'Maths', '2026-12-15');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Tomorrow', 'Fri 18 Dec']);
  expect(await sideways(page)).toBe(false);

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Put these in my calendar' }).click()]);
  expect(file.suggestedFilename()).toBe('courseify-homework.ics');

  await page.goto('./#/home');
  // Due tomorrow, so it is on today's plan and only there.
  const plan = page.getByTestId('home-calendar');
  const soon = page.getByRole('region', { name: 'Coming up' });
  await expect(plan.getByTestId('task')).toHaveCount(1);
  await expect(plan.getByTestId('task')).toContainText('Page 43');
  await expect(soon).toHaveCount(0);

  await page.clock.setFixedTime(new Date(2026, 11, 17, 8));
  await page.reload();
  await expect(soon.getByTestId('task')).toHaveCount(1);
  await expect(plan.getByTestId('task')).toContainText('Read chapter 4');
  await expect(soon).toContainText('since Tue 15 Dec');
  await soon.getByRole('checkbox', { name: /Page 43/ }).click();
  await expect(soon).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(soon.getByTestId('task')).toHaveCount(1);
  await soon.getByRole('checkbox', { name: /Page 43/ }).click();
  await expect(soon).toHaveCount(0);

  await page.goto('./#/homework');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Late' })).toHaveCount(0);
  await page.getByText('Finished (1)').click();
  await page.getByRole('checkbox', { name: /Page 43/ }).click();
  await expect(page.getByRole('heading', { name: 'Late' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit Page 43' }).click();
  const form = page.locator('form').last();
  await form.getByLabel('Due', { exact: true }).fill('2026-12-21');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Tomorrow', 'Mon 21 Dec']);
  await page.getByRole('button', { name: 'Edit Page 43' }).click();
  await form.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('task')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('task')).toHaveCount(2);
});

test('a finished test leads to its mark, with subject, topic and day filled in', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
  await page.goto('./#/homework');
  await add(page, 'Circuits', 'Physics', '2026-12-16', 'Test');
  await page.goto('./#/home');
  await expect(page.getByTestId('test-ahead')).toHaveText(/2\s*days\s*Physics\s*Circuits, Wed 16 Dec/);
  await page.goto('./#/homework');
  await page.getByRole('checkbox', { name: /Circuits/ }).click();
  await page.getByRole('button', { name: 'Enter mark' }).click();
  await expect(page.getByRole('combobox', { name: 'Subject' })).toHaveValue('Physics');
  await expect(page.getByLabel('Date')).toHaveValue('2026-12-16');
  await page.getByRole('textbox', { name: 'Mark', exact: true }).fill('2');
  await page.getByRole('button', { name: 'Add mark' }).click();
  await expect(page.getByTestId('grade-subject')).toContainText('Circuits');
  // Only once: the page opens empty the next time.
  await page.goto('./#/homework');
  await expect(page.getByRole('heading', { name: 'Homework', level: 1 })).toBeVisible();
  await page.goto('./#/grades');
  await expect(page.getByRole('button', { name: 'New mark' })).toBeVisible();
});

test('a message that follows right after another one can still be tapped', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
  await page.goto('./#/homework');
  await add(page, 'Page 43', 'Maths', '2026-12-15');
  await add(page, 'Page 44', 'Maths', '2026-12-15');
  // The second message comes up while the first one is still fading out.
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('.toast-close')!.click();
    setTimeout(() => document.querySelector<HTMLElement>('[data-testid="task"] input')!.click(), 40);
  });
  await page.getByRole('button', { name: 'Undo' }).click({ timeout: 4000 });
  await expect(page.getByTestId('task')).toHaveCount(2);
  await expect(page.getByText('Finished (1)')).toHaveCount(0);
});
