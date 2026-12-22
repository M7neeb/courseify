import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { handle } from '../../server/school/worker.ts';

const RELAY = 'https://courseify-school.vercel.app';
const question = (id: string) => ({ id, kind: 'multiple-choice', prompt: `Question ${id}`, options: ['Right', 'Wrong'], answer: 0, hint: 'h', explanation: 'e' });
const lesson = (id: string) => ({ id, title: `Lesson ${id}`, blocks: [{ id: `${id}-t`, type: 'text', markdown: 'Read this.' }, { id: `${id}-q`, type: 'quiz', questions: [1, 2, 3, 4].map((n) => question(`${id}-${n}`)) }] });
const course = {
  schemaVersion: 2, kind: 'course', id: 'physics-10', title: 'Physics 10', description: 'd', subject: 'Physics', language: 'en', version: '1.0',
  modules: ['a', 'b', 'c'].map((m) => ({ id: m, title: `Unit ${m.toUpperCase()}`, lessons: [1, 2].map((n) => lesson(`${m}${n}`)) }))
};

/** A pretend WebUntis behind the real relay. `state` can be changed while a test runs. */
async function untis(page: Page) {
  const state = { exam: 20270105, refused: false, sent: [] as string[] };
  const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers });
  const server = (async (address: string, init: RequestInit) => {
    const url = new URL(address);
    const body = String(init.body ?? '');
    state.sent.push(body);
    if (url.hostname === 'schoolsearch.webuntis.com') return json({ result: { schools: [{ server: 'erato.webuntis.com', loginName: 'bk-nord', displayName: 'Berufskolleg Nord', address: 'Köln' }] } });
    if (body.includes('getAppSharedSecret')) return json(body.includes('"password":"right"') ? { result: 'GEZDGNBVGY3TQOJQ' } : { error: { code: -8504 } });
    if (body.includes('getUserData2017')) return state.refused ? json({ error: { code: -8504 } }) : json({ result: { userData: { elemType: 'STUDENT', elemId: 42 } } }, { 'Set-Cookie': 'JSESSIONID=1' });
    if (url.pathname.endsWith('/weekly/data')) {
      const date = Number(url.searchParams.get('date')!.replace(/-/g, ''));
      const period = (startTime: number, endTime: number, id: number, more = {}) => ({ date, startTime, endTime, elements: [{ type: 3, id }], ...more });
      return json({ data: { result: { data: { elements: [{ type: 3, id: 1, longName: 'Maths' }, { type: 3, id: 2, longName: 'Physics' }, { type: 3, id: 3, longName: 'Sport' }], elementPeriods: { 42: [period(730, 900, 1), period(920, 1430, 2), period(1440, 1610, 3, { cellState: 'CANCEL' })] } } } } });
    }
    if (url.pathname.endsWith('/homeworks/lessons')) return json({ data: { homeworks: [{ id: 5, lessonId: 1, dueDate: 20261223, text: 'Page 43' }], lessons: [{ id: 1, subject: 'Maths (M)' }] } });
    if (url.pathname.endsWith('/exams')) return json({ data: { exams: [{ id: 3, examDate: state.exam, startTime: 800, subject: 'Physics', name: '' }] } });
    return json({});
  }) as unknown as typeof fetch;
  await page.route(`${RELAY}/**`, async (route) => {
    const r = route.request();
    const res = await handle(new Request(r.url(), { method: r.method(), headers: { ...(await r.allHeaders()), origin: 'http://localhost:4173' }, body: r.postData() ?? undefined }), {}, server);
    await route.fulfill({ status: res.status, headers: { ...Object.fromEntries(res.headers), 'access-control-allow-origin': '*' }, body: await res.text() });
  });
  return state;
}

test('Untis: connect once, and lessons, homework and tests are in the calendar, planned by the clock', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 7));
  const state = await untis(page);
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Physics 10”.')).toBeVisible();

  await page.goto('./#/school');
  await page.getByLabel('Name or town of your school').fill('Berufskolleg');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: /Berufskolleg Nord/ }).click();
  await page.getByLabel('User name').fill('max');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('refused the sign-in');
  await expect(page.getByTestId('school-app')).toHaveCount(0);
  await page.getByLabel('Password').fill('right');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByTestId('school-app')).toContainText('Berufskolleg Nord');
  await expect(page.getByTestId('school-app')).toContainText('homework and tests: 2');

  // The test found its course by the subject; one tap plans it.
  await page.goto('./#/calendar/2027-01-05');
  await page.getByRole('button', { name: 'Pick them' }).click();
  await expect(page.getByLabel('Learn for it from a course')).toHaveValue('physics-10');
  await page.getByRole('button', { name: 'Save' }).click();

  await page.getByText('How long do you want to study?').click();
  await page.getByLabel('Way home in minutes').fill('90');
  await page.getByLabel('Start on school days').fill('18:00');
  await page.getByLabel('Start on school days').blur();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  const times = page.getByTestId('calendar-day').getByTestId('day-times');
  const rows = times.locator(':scope > li');
  await expect(rows.nth(0)).toContainText('07:30–14:30');
  await expect(rows.nth(1)).toContainText('16:00');
  await expect(rows.nth(1)).toContainText('Home');
  await expect(rows.nth(2)).toContainText('18:00–18:20');
  await expect(rows.nth(2)).toContainText('Page 43');
  await expect(rows.nth(3)).toContainText('18:30');
  await expect(rows.nth(3)).toContainText('Physics');
  await expect(rows.nth(3)).toContainText('1 lesson');
  await expect(rows.last()).toContainText('Free time');
  await rows.nth(0).getByText('School').click();
  await expect(rows.nth(0)).toContainText('Cancelled');

  // Home has it too, after closing the app, without asking the school for the password again.
  await page.goto('./#/home');
  await page.reload();
  await expect(page.getByTestId('home-calendar').getByTestId('day-times')).toContainText('07:30–14:30');
  expect(state.sent.filter((s) => s.includes('password')).length).toBe(2);

  // The school moves the test: it moves here, with its plan. Ticked homework stays ticked.
  await page.goto('./#/homework');
  // Not check(): once ticked, the box moves to the finished ones and can't be looked at again.
  await page.getByRole('checkbox', { name: /Page 43/ }).click();
  await expect(page.getByText('Finished (1)')).toBeVisible();
  state.exam = 20270115;
  await page.goto('./#/school');
  await page.getByRole('button', { name: 'Refresh now' }).click();
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeEnabled();
  await page.goto('./#/homework');
  await expect(page.getByRole('heading', { name: 'Fri 15 Jan' })).toBeVisible();
  await expect(page.getByText('Finished (1)')).toBeVisible();

  // The sign-in is not in a backup.
  await page.goto('./#/settings');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /backup/i }).first().click()]);
  const saved = readFileSync((await file.path())!, 'utf8');
  expect(saved).toContain('Page 43');
  expect(saved).not.toContain('GEZDGNBVGY3TQOJQ');

  // A refused sign-in says so and is not tried again by itself.
  state.refused = true;
  await page.goto('./#/school');
  await page.getByRole('button', { name: 'Refresh now' }).click();
  await expect(page.getByTestId('school-app')).toContainText('refused the sign-in');
  const tries = state.sent.length;
  await page.reload();
  await expect(page.getByTestId('school-app')).toContainText('refused the sign-in');
  expect(state.sent.length).toBe(tries);
  await page.getByRole('button', { name: /Disconnect Untis/ }).click();
  await expect(page.getByTestId('school-app')).toHaveCount(0);
  await page.goto('./#/homework');
  await expect(page.getByRole('heading', { name: 'Fri 15 Jan' })).toBeVisible();
});

test('a search that does not get through says so and can be tried again', async ({ page }) => {
  const cors = { 'access-control-allow-origin': '*' };
  let up = false;
  await page.route(`${RELAY}/health`, (route) => route.fulfill({ headers: cors, json: { ok: true } }));
  await page.route(`${RELAY}/untis/schools`, (route) => up
    ? route.fulfill({ headers: cors, json: { schools: [{ server: 'erato.webuntis.com', school: 'bk-nord', name: 'Berufskolleg Nord', address: 'Köln' }], more: false } })
    : route.fulfill({ status: 502, headers: cors, json: { error: 'unreachable' } }));
  await page.goto('./#/school');
  const search = page.getByLabel('Name or town of your school');
  await search.fill('Berufskolleg');
  await search.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  up = true;
  await search.press('Enter');
  await expect(page.getByRole('button', { name: /Berufskolleg Nord/ })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('Moodle is asked directly, and a missing relay only hides what needs it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date(2026, 11, 22, 7));
  await page.route(`${RELAY}/**`, (route) => route.fulfill({ status: 404, body: 'x' }));
  await page.route('https://moodle.schule.de/**', (route) => {
    const body = route.request().postData() ?? '';
    const reply = route.request().url().includes('token.php')
      ? body.includes('password=right') ? { token: 'abc' } : { errorcode: 'invalidlogin' }
      : body.includes('get_action_events') ? { events: [{ id: 1, activityname: 'Essay', modulename: 'assign', timesort: new Date(2026, 11, 28, 20).getTime() / 1000, course: { shortname: 'English' } }] } : { weeks: [] };
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: reply });
  });
  await page.goto('./#/school');
  await expect(page.getByRole('status')).toContainText('not available at the moment');
  await page.getByRole('button', { name: 'Moodle', exact: true }).click();
  await page.getByLabel('Address of your Moodle').fill('moodle.schule.de/login/index.php');
  await page.getByLabel('User name').fill('max');
  await page.getByLabel('Password').fill('right');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByTestId('school-app')).toContainText('moodle.schule.de');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.goto('./#/homework');
  await expect(page.getByTestId('task')).toContainText('Essay');
});
