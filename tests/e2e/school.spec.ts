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
  const state = { exam: 20270105, refused: false, off: 0, homework: [] as object[], sent: [] as string[] };
  const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers });
  const server = (async (address: string, init: RequestInit) => {
    const url = new URL(address);
    const body = String(init.body ?? '');
    state.sent.push(body);
    if (url.hostname === 'schoolsearch.webuntis.com') return json({ result: { schools: [{ server: 'erato.webuntis.com', loginName: 'bk-nord', displayName: 'Berufskolleg Nord', address: 'Köln' }] } });
    if (body.includes('getAppSharedSecret')) return json(body.includes('"password":"right"') ? { result: 'GEZDGNBVGY3TQOJQ' } : { error: { code: -8504 } });
    if (body.includes('getUserData2017')) return state.refused ? json({ error: { code: -8504 } }) : json({ result: { userData: { elemType: 'STUDENT', elemId: 42 }, masterData: { holidays: [{ id: 1, longName: 'Winter holidays', startDate: '2026-12-24', endDate: '2027-01-03' }], teachers: [{ id: 9, lastName: 'Miller' }] } } }, { 'Set-Cookie': 'JSESSIONID=1' });
    if (url.pathname.endsWith('/weekly/data')) {
      const date = Number(url.searchParams.get('date')!.replace(/-/g, ''));
      const period = (startTime: number, endTime: number, id: number, more = {}) => ({ date, startTime, endTime, elements: [{ type: 3, id }, { type: 2, id: 9 }], ...more });
      return json({ data: { result: { data: { elements: [{ type: 3, id: 1, longName: 'Maths' }, { type: 3, id: 2, longName: 'Physics' }, { type: 3, id: 3, longName: 'Sport' }, { type: 2, id: 9, name: 'MIL' }], elementPeriods: { 42: [period(730, 900, 1, date === state.off ? { cellState: 'CANCEL' } : {}), period(920, 1430, 2), period(1440, 1610, 3, { cellState: 'CANCEL' })] } } } } });
    }
    if (url.pathname.endsWith('/homeworks/lessons')) return json({ data: { homeworks: [{ id: 5, lessonId: 1, dueDate: 20261223, text: 'Page 43' }, ...state.homework], lessons: [{ id: 1, subject: 'Maths (M)' }] } });
    if (url.pathname.endsWith('/exams')) return json({ data: { exams: [{ id: 3, examDate: state.exam, startTime: 800, subject: 'Physics', name: '' }] } });
    if (url.pathname.endsWith('/newsWidgetData')) return json({ data: { messagesOfDay: [{ id: 8, subject: 'Canteen closed', text: 'No warm food <b>on Friday</b>.' }] } });
    if (url.pathname.endsWith('/token/new')) return new Response('aa.bb.cc');
    if (url.pathname.endsWith('/v1/messages')) return json({ incomingMessages: [{ id: 4, subject: 'Bring your folder', contentPreview: 'By Thursday, please.', sentDateTime: '2026-12-21T10:00:00', isMessageRead: false, sender: { displayName: 'Miller' } }] });
    if (url.pathname.endsWith('/absences/students')) return json({ data: { absences: [{ id: 1, startDate: 20261110, endDate: 20261110, startTime: 730, endTime: 1430, reason: 'Ill', isExcused: true }, { id: 2, startDate: 20261202, endDate: 20261202, startTime: 730, endTime: 900, reason: '', isExcused: false }] } });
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
  const parts = page.getByTestId('school-parts');
  for (const part of ['Homework 1', 'Tests 1', 'Holidays 1', 'Absences 2', 'News 1', 'Messages 1']) await expect(parts).toContainText(part);

  // Everything else the school app has: letters, absences, and what is on right now.
  await expect(page.getByTestId('school-now')).toContainText('School starts at 07:30 with Maths');
  const letter = page.getByTestId('school-news').filter({ hasText: 'Bring your folder' });
  await letter.locator('summary').click();
  await expect(letter).toContainText('By Thursday, please.');
  await expect(page.getByText('2 entries this school year. Not excused: 1.')).toBeVisible();
  await page.goto('./#/home');
  await expect(page.getByTestId('school-changes')).toContainText(/Today\s*Ends at 14:30 instead of 16:10\.\s*Cancelled: Sport \(14:40\)\./);

  // The timetable is the school's, with the teacher, what is cancelled, and the holidays.
  await page.goto('./#/timetable');
  const grid = page.getByTestId('week-grid');
  const tuesday = grid.getByRole('region', { name: 'Tuesday 22 December' });
  await expect(tuesday).toContainText('Miller');
  await expect(tuesday).toContainText('Cancelled');
  await expect(grid.getByRole('region', { name: 'Friday 25 December' })).toContainText('Winter holidays');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  // The test found its course by the subject; one tap plans it.
  await page.goto('./#/calendar/2027-01-05');
  await page.getByTestId('calendar-day').getByRole('link', { name: 'Plan for Physics' }).click();
  await page.getByRole('button', { name: 'Learn with Physics 10' }).click();
  await expect(page.getByRole('link', { name: 'Lesson a1' })).toBeVisible();
  await page.goto('./#/calendar/2027-01-05');

  await page.getByText('How long do you want to study?').click();
  await page.getByLabel('Way home in minutes').fill('90');
  await page.getByLabel('Start on school days').fill('18:00');
  await page.getByLabel('Start on school days').blur();
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  const times = page.getByTestId('calendar-day').getByTestId('day-times');
  const rows = times.locator(':scope > li');
  await expect(rows.nth(0).getByTestId('lessons').getByRole('listitem')).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(/07:30to09:00\s*Maths\s*Miller/);
  await expect(rows.nth(1)).toContainText('16:00');
  await expect(rows.nth(1)).toContainText('Home');
  await expect(rows.nth(2)).toContainText('18:00to18:20');
  await expect(rows.nth(2)).toContainText('Page 43');
  await expect(rows.nth(3)).toContainText('18:30');
  await expect(rows.nth(3)).toContainText('Physics');
  await expect(rows.nth(3).getByRole('link', { name: 'Lesson a1' })).toBeVisible();
  await expect(rows.last()).toContainText('Free time');
  await expect(rows.nth(0)).toContainText('Cancelled');

  // Home has it too, after closing the app, without asking the school for the password again.
  await page.goto('./#/home');
  await page.reload();
  await expect(page.getByTestId('home-calendar').getByTestId('day-times')).toContainText('Physics');
  await expect(page.getByTestId('test-ahead')).toContainText('Physics');
  await expect(page.getByRole('region', { name: 'From school' })).toContainText('Canteen closed');
  expect(state.sent.filter((s) => s.includes('password')).length).toBe(2);

  // The school moves the test: it moves here, with its plan. Ticked homework stays ticked.
  await page.goto('./#/homework');
  // Not check(): once ticked, the box moves to the finished ones and can't be looked at again.
  await page.getByRole('checkbox', { name: /Page 43/ }).click();
  await expect(page.getByText('Finished (1)')).toBeVisible();
  state.exam = 20270115;
  await page.goto('./#/school');
  await expect(page.getByTestId('school-change')).toHaveCount(0);
  await page.getByRole('button', { name: 'Refresh now' }).click();
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeEnabled();
  await expect(page.getByTestId('school-change')).toHaveText(/Physics: new date\s*Fri 15 Jan instead of Tue 5 Jan/);
  await page.goto('./#/homework');
  await expect(page.getByRole('heading', { name: 'Fri 15 Jan' })).toBeVisible();
  await expect(page.getByText('Finished (1)')).toBeVisible();

  // The sign-in is not in a backup.
  await page.goto('./#/settings');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /backup/i }).first().click()]);
  const saved = readFileSync((await file.path())!, 'utf8');
  expect(saved).toContain('Page 43');
  expect(saved).not.toContain('GEZDGNBVGY3TQOJQ');
  for (const letters of ['Canteen', 'folder']) expect(saved).not.toContain(letters);

  // A refused sign-in says so and is not tried again by itself.
  state.refused = true;
  await page.goto('./#/school');
  await expect(page.locator('html')).not.toHaveAttribute('data-nav', /./);
  const before = state.sent.length;
  await page.getByRole('button', { name: 'Refresh now' }).click();
  // Two steps, to tell a lost tap from a lost message.
  await expect.poll(() => state.sent.length).toBeGreaterThan(before);
  await expect(page.getByTestId('school-app')).toContainText('refused the sign-in');
  // The button comes back once it is written down.
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeEnabled();
  const tries = state.sent.length;
  await page.reload();
  await expect(page.getByTestId('school-app')).toContainText('refused the sign-in');
  expect(state.sent.length).toBe(tries);
  await page.getByRole('button', { name: /Disconnect Untis/ }).click();
  await expect(page.getByTestId('school-app')).toHaveCount(0);
  await page.goto('./#/homework');
  await expect(page.getByRole('heading', { name: 'Fri 15 Jan' })).toBeVisible();
});

async function connect(page: Page) {
  await page.goto('./#/school');
  await page.getByLabel('Name or town of your school').fill('Berufskolleg');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: /Berufskolleg Nord/ }).click();
  await page.getByLabel('User name').fill('max');
  await page.getByLabel('Password').fill('right');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByTestId('school-app')).toContainText('Berufskolleg Nord');
}

test('what changes at school is told once, leads to its day, and counts until it was looked at', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 7));
  await page.setViewportSize({ width: 1280, height: 900 });
  const state = await untis(page);
  await connect(page);
  await expect(page.getByText('As soon as something changes in your school apps')).toBeVisible();
  // Two weeks later than now, after the holidays.
  state.off = 20270105;
  state.homework = [{ id: 6, lessonId: 1, dueDate: 20270105, text: 'Page 50' }];
  await page.goto('./#/calendar');
  const link = page.getByRole('navigation').getByRole('link', { name: /School apps/ });
  await expect(link).toHaveText('School apps');
  await page.clock.setFixedTime(new Date(2026, 11, 22, 8));
  await page.getByTestId('school-status').getByRole('button', { name: 'Refresh now' }).click();
  await expect(link).toHaveText(/School apps\s*New:\s*2/);
  // The month says it, too.
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.locator(`[data-day='2027-01-05']`)).toHaveAccessibleName(/from 09:20.*Maths: Page 50/);

  await page.clock.setFixedTime(new Date(2026, 11, 22, 9));
  await link.click();
  const changes = page.getByTestId('school-change');
  await expect(changes).toHaveCount(2);
  await expect(changes.filter({ hasText: 'New homework in Maths' })).toContainText('Page 50. Due Tue 5 Jan');
  await expect(changes.first()).toHaveClass(/unread/);
  await expect(link).toHaveText('School apps');
  // Only the changes, only the letters.
  await page.getByRole('button', { name: 'Letters', exact: true }).click();
  await expect(changes).toHaveCount(0);
  await expect(page.getByTestId('school-news').first()).toBeVisible();
  await page.getByRole('button', { name: 'Changes', exact: true }).click();
  await expect(page.getByTestId('school-news')).toHaveCount(0);
  await changes.filter({ hasText: 'Maths is cancelled' }).getByRole('link').click();
  await expect(page.getByTestId('calendar-day').getByRole('heading', { level: 2 })).toHaveText('Tuesday 5 January');
  await expect(page.getByTestId('calendar-day')).toContainText('Starts at 09:20 instead of 07:30.');

  // Asked again and after a restart there is nothing new, and the list is still there.
  await page.getByRole('button', { name: 'Refresh now' }).click();
  await expect(page.getByRole('button', { name: 'Refresh now' })).toBeEnabled();
  await page.reload();
  await expect(link).toHaveText('School apps');
  await page.goto('./#/school');
  await expect(changes).toHaveCount(2);
  await expect(changes.first()).not.toHaveClass(/unread/);
  await expect(page.getByTestId('until-break')).toHaveText(/2 school days, then Winter holidays\s*from Thu 24 Dec/);
});

test('a lesson opens from the week and the timetable, and homework from it is due in the next one', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 22, 7));
  await untis(page);
  await connect(page);
  await page.goto('./#/calendar');
  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await page.getByTestId('week-grid').getByRole('button', { name: /07:30 to 09:00, Maths/ }).click();
  const card = page.getByTestId('lesson-open');
  await expect(card).toContainText(/Maths\s*07:30–09:00, Miller/);
  await card.getByRole('button', { name: 'Add homework' }).click();
  await expect(card.getByLabel('Subject')).toHaveValue('Maths');
  await expect(card.getByLabel('Due', { exact: true })).toHaveValue('2026-12-29');
  await card.getByLabel('What do you have to do?', { exact: false }).fill('Page 99');
  await card.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Tue 29 Dec');
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);

  await page.goto('./#/timetable');
  await page.getByRole('button', { name: 'Next week' }).click();
  await page.getByTestId('week-grid').getByRole('button', { name: /07:30 to 09:00, Maths/ }).click();
  await expect(card.getByTestId('task')).toContainText('Page 99');
  // Homework written down in a coming lesson is due after that one.
  await card.getByRole('button', { name: 'Add homework' }).click();
  await expect(card.getByLabel('Due', { exact: true })).toHaveValue('2027-01-05');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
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
      : body.includes('get_action_events') ? { events: [{ id: 1, activityname: 'Essay', modulename: 'assign', url: 'https://moodle.schule.de/mod/assign/view.php?id=72', timesort: new Date(2026, 11, 28, 20).getTime() / 1000, course: { shortname: 'English' } }] } : body.includes('get_users_courses') ? [{ id: 7, fullname: 'English 10b Miller' }]
      : body.includes('course_get_contents') ? [{ name: 'Week 1', modules: [{ id: 70, name: 'Reading list', modname: 'resource', url: 'https://moodle.schule.de/mod/resource/view.php?id=70' }] }]
      : body.includes('assign_get_assignments') ? { courses: [{ shortname: 'English', assignments: [{ cmid: 71, name: 'Book report', duedate: new Date(2026, 11, 30, 20).getTime() / 1000, intro: '<p>Two pages about a book.</p>' }] }] }
      : body.includes('get_site_info') ? { userid: 5, functions: [] } : { weeks: [] };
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
  await expect(page.getByTestId('task').filter({ hasText: 'Essay' })).toHaveCount(1);
  // One the calendar leaves out, with what there is to do.
  const report = page.getByTestId('task').filter({ hasText: 'Book report' });
  await report.getByRole('button', { name: 'Details: Book report' }).click();
  await expect(report).toContainText('Two pages about a book.');
  await expect(report.getByRole('link', { name: 'Open in Moodle' })).toHaveAttribute('href', 'https://moodle.schule.de/mod/assign/view.php?id=71');
  // Everything to hand in, with the page to do it on; what was missed can be put aside.
  await page.goto('./#/school');
  await expect(page.getByTestId('hand-in')).toHaveCount(2);
  await expect(page.getByTestId('hand-in').first()).toContainText(/Essay\s*English\s*Mon 28 Dec/);
  await page.clock.setFixedTime(new Date(2026, 11, 29, 7));
  await page.reload();
  await expect(page.getByTestId('hand-in')).toHaveCount(1);
  await page.getByText('1 not handed in').click();
  await page.getByRole('button', { name: 'Essay is settled' }).click();
  await expect(page.getByTestId('hand-in-late')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('hand-in')).toHaveCount(1);
  await expect(page.getByText('1 not handed in')).toHaveCount(0);
  // The course room shows on the page of its subject.
  await page.goto('./#/subjects/englisch');
  await expect(page.getByTestId('school-room')).toContainText('English 10b Miller');
  await expect(page.getByRole('link', { name: 'Reading list' })).toBeVisible();
});
