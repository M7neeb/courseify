import { test, expect, type Page } from '@playwright/test';

const question = (id: string) => ({ id, kind: 'multiple-choice', prompt: `Question ${id}`, options: ['Right', 'Wrong'], answer: 0, hint: 'h', explanation: 'e' });
const lesson = (id: string) => ({ id, title: `Lesson ${id}`, blocks: [{ id: `${id}-t`, type: 'text', markdown: 'Read this.' }, { id: `${id}-q`, type: 'quiz', questions: [1, 2, 3, 4].map((n) => question(`${id}-${n}`)) }] });
const course = {
  schemaVersion: 2, kind: 'course', id: 'physics-10', title: 'Physics 10', description: 'd', subject: 'Physics', language: 'en', version: '1.0',
  modules: ['a', 'b', 'c'].map((m) => ({ id: m, title: `Unit ${m.toUpperCase()}`, lessons: [1, 2].map((n) => lesson(`${m}${n}`)) }))
};

async function start(page: Page) {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 15));
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Physics 10”.')).toBeVisible();
}

async function addTest(page: Page, units: string[], day = '2026-12-28') {
  await page.goto('./#/homework');
  await page.getByRole('radio', { name: 'Test' }).check();
  await page.getByLabel('What is it about?', { exact: false }).fill('Circuits');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Physics');
  await page.getByLabel('On', { exact: true }).fill(day);
  await page.getByLabel('Learn for it from a course').selectOption('Physics 10');
  await expect(page.getByText('Tick at least one unit')).toBeVisible();
  for (const unit of units) await page.getByRole('checkbox', { name: unit }).check();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
}

const steps = (page: Page, region: string | RegExp) => page.getByRole('region', { name: region }).getByTestId('plan-step');

test('a test with units gets a plan: the lesson is ticked on Home and in the plan, and tomorrow moves on', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await addTest(page, ['Unit A', 'Unit B']);
  await page.getByRole('button', { name: 'See the plan' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Physics: Circuits');
  await expect(page.getByText('0 of 4 lessons done')).toBeVisible();
  await expect(steps(page, 'Today')).toHaveCount(1);
  await expect(page.getByText('Lesson c1')).toHaveCount(0);
  // The day before the test has the mock exam.
  await expect(steps(page, 'Sun 27 Dec').filter({ hasText: 'Mock exam' })).toHaveCount(1);

  await page.goto('./#/home');
  const home = page.getByTestId('home-calendar');
  await expect(page.getByTestId('test-ahead')).toContainText(/6\s*days/);
  await home.getByRole('link', { name: 'Lesson a1' }).click();
  await page.getByRole('button', { name: 'Mark done and continue' }).click();
  await page.goto('./#/home');
  await expect(home.getByTestId('plan-step')).toHaveCount(1);
  await expect(home).toContainText('All done for today.');
  await page.reload();
  await expect(home).toContainText('All done for today.');

  await page.clock.setFixedTime(new Date(2026, 11, 23, 15));
  await page.reload();
  await expect(home.getByRole('link', { name: 'Lesson a2' })).toBeVisible();
  await expect(home.getByRole('link', { name: 'Lesson a1' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the mock exam asks only about the units of the test and its result stays in the plan', async ({ page }) => {
  await start(page);
  await addTest(page, ['Unit B'], '2026-12-23');
  await page.getByRole('button', { name: 'See the plan' }).click();
  await steps(page, 'Today').getByRole('link', { name: 'Mock exam' }).click();
  await expect(page.getByText('Questions from the units of your test')).toBeVisible();
  await expect(page.getByRole('radio', { name: '8 questions' })).toBeChecked();
  await page.getByRole('button', { name: 'Start the exam' }).click();
  for (let i = 0; i < 8; i++) {
    await expect(page.locator('.quiz-progress')).toContainText(`Question ${i + 1} of 8`);
    await expect(page.locator('.question')).toContainText(/Question b[12]-/);
    await page.locator('.options .option').filter({ hasText: i < 6 ? 'Right' : 'Wrong' }).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
  }
  await expect(page.locator('.exam-grade')).toHaveText('Grade 3');
  // One unit alone has nothing to compare.
  await expect(page.getByTestId('exam-part')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the plan' }).click();
  await expect(page.getByTestId('trial')).toHaveText(/6 of 8 right.*75%/);
  await expect(steps(page, 'Today').filter({ hasText: 'Mock exam' })).toContainText('done');
  await page.reload();
  await expect(page.getByTestId('trial')).toHaveCount(1);
  // Changing the day of the test keeps the result.
  await page.getByRole('link', { name: 'All homework' }).click();
  await page.getByRole('button', { name: 'Edit Circuits' }).click();
  await expect(page.getByRole('checkbox', { name: 'Unit B' })).toBeChecked();
  await page.locator('form').last().getByLabel('On', { exact: true }).fill('2026-12-29');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: 'Plan for Physics: Circuits' }).click();
  await expect(page.getByTestId('trial')).toHaveCount(1);
});

test('a locked unit can be opened from the plan', async ({ page }) => {
  await start(page);
  await addTest(page, ['Unit C']);
  await page.getByRole('button', { name: 'See the plan' }).click();
  await page.getByRole('button', { name: 'Unlock this course' }).click();
  await expect(page.getByRole('button', { name: 'Unlock this course' })).toHaveCount(0);
  await steps(page, 'Today').getByRole('link', { name: 'Lesson c1' }).click();
  await expect(page.getByText('Read this.')).toBeVisible();
});

test('without its course, or after its day, the plan says so', async ({ page }) => {
  await start(page);
  await addTest(page, ['Unit A']);
  await page.getByRole('button', { name: 'See the plan' }).click();
  await expect(steps(page, 'Today')).toHaveCount(1);
  await page.clock.setFixedTime(new Date(2026, 11, 28, 8));
  await page.reload();
  await expect(page.getByText('Good luck!')).toBeVisible();
  await page.clock.setFixedTime(new Date(2026, 11, 29, 8));
  await page.reload();
  await expect(page.getByText('This test is over.')).toBeVisible();
  await page.goto('./#/home');
  await expect(page.getByTestId('home-calendar').getByTestId('plan-step')).toHaveCount(0);
  await page.goto('./#/homework/plan/nothing');
  await expect(page.getByRole('heading', { name: 'Test not found' })).toBeVisible();
});

test('the plan and the form fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page);
  await addTest(page, ['All units']);
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(await sideways()).toBe(false);
  await page.getByRole('button', { name: 'See the plan' }).click();
  await expect(steps(page, 'Today').first()).toBeVisible();
  expect(await sideways()).toBe(false);
  await page.goto('./#/home');
  await expect(page.getByTestId('home-calendar').getByTestId('plan-step').first()).toBeVisible();
  expect(await sideways()).toBe(false);
});

test('from the days left on Home to a plan in two taps, or to a new course with everything filled in', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 15));
  await page.goto('./#/import');
  const lesson = (id: string) => ({ id, title: `Lesson ${id}`, blocks: [{ id: `${id}-t`, type: 'text', markdown: 'Read this.' }] });
  const course = { schemaVersion: 2, kind: 'course', id: 'circuits', title: 'Circuits', description: 'd', subject: 'Technology', language: 'en', version: '1.0', modules: [{ id: 'm', title: 'Kirchhoff', lessons: [lesson('a'), lesson('b')] }] };
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Circuits”.')).toBeVisible();
  for (const [topic, subject] of [['Kirchhoff', 'Physics'], ['The Weimar Republic', 'History']] as const) {
    await page.goto('./#/calendar/2026-12-21');
    await page.getByRole('button', { name: 'Add homework or a test' }).click();
    await page.getByRole('radio', { name: 'Test' }).check();
    await page.getByLabel('What is it about?', { exact: false }).fill(topic);
    await page.getByRole('combobox', { name: 'Subject' }).fill(subject);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByTestId('calendar-test').filter({ hasText: topic })).toBeVisible();
  }

  await page.goto('./#/home');
  await page.getByTestId('test-ahead').filter({ hasText: 'Kirchhoff' }).click();
  await page.getByRole('button', { name: 'Learn with Circuits' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Lesson a' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Lesson a' })).toBeVisible();

  // Nothing fits this one: the form for a new course knows topic, subject and day.
  await page.goto('./#/home');
  await page.getByTestId('test-ahead').filter({ hasText: 'Weimar' }).click();
  await expect(page.getByRole('button', { name: /Learn with/ })).toHaveCount(0);
  await page.getByText('Study with a course instead').click();
  await page.getByRole('button', { name: 'Create the course' }).click();
  await expect(page.getByLabel('Topic', { exact: true })).toHaveValue('The Weimar Republic');
  await expect(page.locator('main')).toContainText('Subject');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('course-app:create')!).examDetails)).toBe('The test is on Mon 21 Dec.');
});

test('a mock exam over several units names the weak one and links its lessons', async ({ page }) => {
  await start(page);
  await addTest(page, ['Unit A', 'Unit B'], '2026-12-23');
  await page.getByRole('button', { name: 'See the plan' }).click();
  await steps(page, 'Today').getByRole('link', { name: 'Mock exam' }).click();
  // 16 questions in all: the longest exam has every one of them, and it is the one that is ticked.
  await expect(page.getByRole('radio', { name: '16 questions' })).toBeChecked();
  await page.getByRole('radio', { name: '10 questions' }).check();
  await page.getByRole('button', { name: 'Start the exam' }).click();
  // Everything about unit B is wrong.
  for (let i = 0; i < 10; i++) {
    await expect(page.locator('.quiz-progress')).toContainText(`Question ${i + 1} of 10`);
    const b = /Question b/.test((await page.locator('.question').textContent())!);
    await page.locator('.options .option').filter({ hasText: b ? 'Wrong' : 'Right' }).click();
    await page.getByRole('button', { name: 'Check', exact: true }).click();
  }
  const parts = page.getByTestId('exam-part');
  await expect(parts).toHaveCount(2);
  await expect(parts.first()).toContainText('Unit B');
  await expect(parts.first()).toContainText(/0 of [1-9] right/);
  await expect(parts.last().getByRole('link')).toHaveCount(0);
  await parts.first().getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/course\/[^/]+\/b[12]$/);
  await expect(page.getByRole('heading', { name: /^Lesson b[12]$/ })).toBeVisible();
  // A new exam starts without the old result.
  await page.goBack();
  await expect(page.getByTestId('exam-part')).toHaveCount(0);
});

test('Home on a phone shows one unit of a course, the rest opens; a wide screen shows more', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await page.goto('./#/course/physics-10/a1');
  await expect(page.getByRole('heading', { name: 'Lesson a1' })).toBeVisible();
  await page.goto('./#/home');
  const units = page.locator('.cf-timeline > li');
  await expect(units).toHaveCount(1);
  await expect(units).toContainText('Unit A');
  await page.getByRole('button', { name: 'See all (3)' }).click();
  await expect(units).toHaveCount(3);
  await expect(units.last().locator('.cf-unit-dot')).toHaveText('3');
  await page.getByRole('button', { name: 'Show less' }).click();
  await expect(units).toHaveCount(1);
  await page.setViewportSize({ width: 1280, height: 844 });
  await expect(units).toHaveCount(3);
});

test('a milestone is named under the date, covers nothing and goes away once it was looked at', async ({ page }) => {
  await start(page);
  await page.goto('./#/home');
  const news = page.locator('.cf-mast-news');
  await expect(page.locator('.cf-mast')).toBeVisible();
  // The first look at an old library is quiet.
  await expect.poll(() => page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const get = open.result.transaction('kv').objectStore('kv').get('milestones');
      get.onsuccess = () => (open.result.close(), done(Boolean(get.result)));
    };
  }))).toBe(true);
  await expect(news).toHaveText('');
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => {
      const tx = open.result.transaction('progress', 'readwrite');
      tx.objectStore('progress').put({ courseId: 'physics-10', answers: {}, videoOverrides: {}, completedLessons: ['a1'] });
      tx.oncomplete = () => (open.result.close(), done());
    };
  }));
  await page.reload();
  await expect(news).toContainText('Milestone reached');
  await expect(page.locator('.toast')).toHaveCount(0);
  // Still there after a look at another page.
  await page.goto('./#/calendar');
  await page.goto('./#/home');
  await expect(news).toContainText('Milestone reached');
  await news.getByRole('link').click();
  await expect(page.getByRole('heading', { name: 'Milestones' })).toBeVisible();
  // What was reached and what is next; the rest on demand.
  const stones = page.locator('.cf-milestones > li');
  await expect(stones.first()).toHaveClass(/earned/);
  await expect(stones).toHaveCount(4);
  await page.getByRole('button', { name: 'Show all 16' }).click();
  await expect(stones).toHaveCount(16);
  await page.goto('./#/home');
  await expect(page.locator('.cf-mast')).toBeVisible();
  await expect(news).toHaveText('');
});
