import { test, expect, devices, type BrowserContext, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { VERSION } from '../../src/core/version.ts';
import { CATALOG_INFO } from '../../src/core/catalogEntries.ts';
import { handle } from '../../server/leaderboard/worker.ts';
import { memoryDb } from '../../server/leaderboard/memoryDb.ts';

// Sync between a PC and a phone through Google Drive. Google is replaced by a fake: the sign-in page
// sends the app straight back with a code, a fake sign-in helper trades it for tokens, and a small
// in-memory Drive keeps the one sync file.

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));
const kindsCourse = fileURLToPath(new URL('../fixtures/new-kinds-course.json', import.meta.url));

interface FakeDrive {
  file: { id: string; version: number; bytes: Buffer } | null;
  uploads: number;
  /** Photos, by their name in Drive. */
  photos: Map<string, Buffer>;
  prompts: string[];
  /** Calls to the sign-in helper, by path. */
  helper: string[];
  /** Refresh tokens the fake Google still accepts. */
  validRefresh: Set<string>;
}

function newDrive(): FakeDrive {
  return { file: null, uploads: 0, photos: new Map(), prompts: [], helper: [], validRefresh: new Set() };
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS'
};

async function fakeGoogle(context: BrowserContext, drive: FakeDrive) {
  // Sign-in: straight back to the app with a one-time code, as Google does once the learner agreed.
  const challenges = new Map<string, string>();
  await context.route('https://accounts.google.com/**', async (route) => {
    const url = new URL(route.request().url());
    drive.prompts.push(url.searchParams.get('prompt') ?? '');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    const code = `code-${drive.prompts.length}`;
    challenges.set(code, url.searchParams.get('code_challenge')!);
    const back = `${url.searchParams.get('redirect_uri')}?state=${url.searchParams.get('state')}&code=${code}&scope=x`;
    await route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(back)})</script>` });
  });
  // The sign-in helper: code -> tokens, refresh token -> new access token.
  await context.route('https://token-helper.test/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'Access-Control-Allow-Headers': 'Content-Type' } });
    const path = new URL(req.url()).pathname;
    drive.helper.push(path);
    const body = req.postDataJSON();
    const json = (status: number, data: unknown) => route.fulfill({ status, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (path === '/token') {
      // PKCE: the verifier must match the challenge sent to Google.
      const hash = createHash('sha256').update(body.code_verifier).digest('base64url');
      expect(hash).toBe(challenges.get(body.code));
      expect(body.redirect_uri).toBe('http://localhost:4173/');
      const refresh = `refresh-${body.code}`;
      drive.validRefresh.add(refresh);
      return json(200, { access_token: 'fake-token', expires_in: 3599, refresh_token: refresh });
    }
    if (path === '/refresh') {
      if (!drive.validRefresh.has(body.refresh_token)) return json(401, { error: 'invalid_grant' });
      return json(200, { access_token: 'fake-token', expires_in: 3599 });
    }
    return json(400, { error: 'bad_request' });
  });
  await context.route('https://oauth2.googleapis.com/**', (route) => route.fulfill({ status: 200, headers: CORS, body: '' }));
  await context.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    expect(req.headers().authorization).toBe('Bearer fake-token');
    const url = new URL(req.url());
    const json = (body: unknown) => route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (url.pathname === '/drive/v3/about') return json({ user: { emailAddress: 'learner@example.com' } });
    if (url.pathname === '/drive/v3/files' && req.method() === 'GET') {
      expect(url.searchParams.get('spaces')).toBe('appDataFolder');
      if (url.searchParams.get('q')!.includes('courseify-photo-')) return json({ files: [...drive.photos.keys()].map((name) => ({ id: name, name })) });
      return json({ files: drive.file ? [{ id: drive.file.id, version: String(drive.file.version) }] : [] });
    }
    if (url.pathname.startsWith('/drive/v3/files/courseify-photo-')) return route.fulfill({ status: 200, headers: CORS, body: drive.photos.get(url.pathname.split('/').at(-1)!)! });
    if (url.pathname.startsWith('/drive/v3/files/') && req.method() === 'GET') {
      if (url.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, headers: CORS, body: drive.file!.bytes });
      return json({ version: String(drive.file!.version) });
    }
    if (url.pathname === '/upload/drive/v3/files' && req.method() === 'POST') {
      // multipart: the metadata part, then the gzip part.
      const body = req.postDataBuffer()!;
      const picture = body.includes('Content-Type: image/jpeg\r\n\r\n');
      const marker = Buffer.from(`Content-Type: ${picture ? 'image/jpeg' : 'application/gzip'}\r\n\r\n`);
      const start = body.indexOf(marker) + marker.length;
      const end = body.lastIndexOf(Buffer.from('\r\n--'));
      const meta = JSON.parse(body.subarray(body.indexOf(Buffer.from('{')), body.indexOf(Buffer.from('}\r\n')) + 1).toString());
      expect(meta.parents).toEqual(['appDataFolder']);
      if (picture) {
        drive.photos.set(meta.name, Buffer.from(body.subarray(start, end)));
        return json({ id: meta.name });
      }
      drive.file = { id: 'file-1', version: 1, bytes: Buffer.from(body.subarray(start, end)) };
      drive.uploads += 1;
      return json({ id: 'file-1' });
    }
    if (url.pathname === '/upload/drive/v3/files/file-1' && req.method() === 'PATCH') {
      drive.file = { id: 'file-1', version: drive.file!.version + 1, bytes: req.postDataBuffer()! };
      drive.uploads += 1;
      return json({ id: 'file-1' });
    }
    return route.fulfill({ status: 404, headers: CORS, body: 'not faked' });
  });
}

/** What is in Drive right now: the course ids of the library. */
function driveCourses(drive: FakeDrive): string[] {
  const bytes = drive.file!.bytes;
  expect(bytes[0]).toBe(0x1f); // gzip
  const file = JSON.parse(gunzipSync(bytes).toString('utf8'));
  expect(file.kind).toBe('courseify-sync');
  return (file.data.courses as { id: string }[]).map((c) => c.id).sort();
}

async function importFile(page: Page, path: string, title: string) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(path);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText(`Imported “${title}”.`)).toBeVisible();
}

async function syncNow(page: Page) {
  await page.goto('./#/settings/section/data');
  const card = page.getByTestId('sync-card');
  await card.getByRole('button', { name: 'Sync now' }).click();
  await expect(card.getByRole('button', { name: 'Sync now' })).toBeEnabled();
}

async function connect(page: Page) {
  await page.goto('./#/settings/section/data');
  await page.getByTestId('sync-card').getByRole('button', { name: 'Connect Google Drive' }).click();
  await expect(page.getByTestId('sync-card').getByText('Connected to Google Drive as learner@example.com.')).toBeVisible();
  await expect(page.getByTestId('sync-last')).toContainText('Last synced');
}

test('PC and phone stay in step through Google Drive', async ({ browser, context, page, browserName }) => {
  const drive = newDrive();
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));

  // The PC connects first: its library goes up to Drive.
  await fakeGoogle(context, drive);
  await importFile(page, sampleCourse, 'Networking basics');
  await connect(page);
  expect(drive.prompts).toEqual(['consent select_account']);
  expect(drive.helper).toEqual(['/token']);
  expect(driveCourses(drive)).toEqual(['networking-basics']);

  // The phone connects: it gets the PC's course, adds one of its own and syncs.
  const phoneContext = await browser.newContext({
    ...(browserName === 'webkit' ? devices['iPhone 15'] : {}),
    baseURL: 'http://localhost:4173/',
    serviceWorkers: 'block',
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'course-app:catalogSeen', value: JSON.stringify(CATALOG_INFO.map((e) => e.id)) }, { name: 'courseify.settingsWhole', value: '1' }, { name: 'courseify.newsSeen', value: VERSION }] }]
    }
  });
  await fakeGoogle(phoneContext, drive);
  const phone = await phoneContext.newPage();
  phone.on('pageerror', (err) => errors.push(err.message));
  await phone.goto('./#/settings/section/data');
  await connect(phone);
  await phone.goto('./#/library');
  await expect(phone.getByRole('heading', { name: 'Networking basics' }).first()).toBeVisible();
  await importFile(phone, kindsCourse, 'New question kinds');
  await syncNow(phone);
  expect(driveCourses(drive)).toEqual(['networking-basics', 'new-kinds']);

  // Back on the PC: opening the app pulls the phone's course in.
  await page.goto('./#/library');
  await page.reload();
  await expect(page.getByText('Updated with your progress from your other device.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'New question kinds' }).first()).toBeVisible();

  // Deleting on the PC removes the course on the phone too (it waits in the phone's trash).
  const card = page.locator('.course-card, li, article').filter({ has: page.getByRole('heading', { name: 'New question kinds', exact: true }) }).filter({ has: page.getByLabel('More course actions') }).last();
  await card.getByLabel('More course actions').click();
  page.once('dialog', (dialog) => void dialog.accept());
  await card.getByRole('button', { name: 'Delete' }).click();
  await syncNow(page);
  expect(driveCourses(drive)).toEqual(['networking-basics']);
  await syncNow(phone);
  await phone.goto('./#/library');
  await expect(phone.getByRole('heading', { name: 'Networking basics' }).first()).toBeVisible();
  await expect(phone.getByRole('heading', { name: 'New question kinds' })).toHaveCount(0);
  await phone.goto('./#/trash');
  await expect(phone.getByText('New question kinds').first()).toBeVisible();

  // Closing the app and opening it again within the hour: the saved token is used, no trip anywhere.
  const promptsBefore = drive.prompts.length;
  const helperBefore = drive.helper.length;
  await phone.goto('./#/home');
  await phone.reload();
  await syncNow(phone);
  expect(drive.prompts.length).toBe(promptsBefore);
  expect(drive.helper.length).toBe(helperBefore);

  // An hour later the token has run out: the app gets a new one from the helper, without leaving.
  await phone.evaluate(() => localStorage.removeItem('course-app:syncToken'));
  await phone.goto('./#/home');
  await phone.reload();
  await expect.poll(() => drive.helper.slice(helperBefore)).toEqual(['/refresh']);
  await expect(phone).toHaveURL(/#\/home$/);
  expect(drive.prompts.length).toBe(promptsBefore);
  await phone.goto('./#/settings/section/data');
  await expect(phone.getByTestId('sync-card').getByText('Connected to Google Drive as learner@example.com.')).toBeVisible();

  // Google stops accepting the sign-in (access removed in the Google account): the card asks to sign
  // in again, and Sync now goes to Google and reconnects.
  drive.validRefresh.clear();
  await phone.evaluate(() => localStorage.removeItem('course-app:syncToken'));
  await phone.reload();
  const syncCard = phone.getByTestId('sync-card');
  await expect(syncCard.getByText('Google wants you to sign in again. Tap Sync now.')).toBeVisible();
  await syncCard.getByRole('button', { name: 'Sync now' }).click();
  await expect(phone).toHaveURL(/#\/settings\/section\/data$/);
  await expect(syncCard.getByText('Google wants you to sign in again.')).toHaveCount(0);
  await expect(phone.getByTestId('sync-last')).toContainText('Last synced');
  expect(drive.prompts.length).toBe(promptsBefore + 1);

  await phoneContext.close();
  expect(errors).toEqual([]);
});

test('sync starts while the browser is still asking whether to keep the data', async ({ context, page }) => {
  // Firefox answers "keep this site's data?" only once the learner clicks its prompt, so the
  // promise can stay open the whole visit. Nothing else may wait for it.
  await context.addInitScript(() => {
    if (navigator.storage) {
      navigator.storage.persisted = () => Promise.resolve(false);
      navigator.storage.persist = () => new Promise<boolean>(() => {});
    }
  });
  const drive = newDrive();
  await fakeGoogle(context, drive);
  await importFile(page, sampleCourse, 'Networking basics');
  await connect(page);
  expect(driveCourses(drive)).toEqual(['networking-basics']);
});

/** What the browser itself has kept, read from a page of the same address that runs no app. */
async function keptBy(context: BrowserContext) {
  const page = await context.newPage();
  await page.route('**/bare', (route) => route.fulfill({ contentType: 'text/html', body: '<p>bare</p>' }));
  await page.goto('./bare');
  const kept = await page.evaluate(async () => {
    const names = (await indexedDB.databases()).map((d) => d.name!);
    const rows: string[] = [];
    for (const name of names) {
      const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
      for (const store of db.objectStoreNames) rows.push(...(await new Promise<unknown[]>((ok) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); })).map((x) => JSON.stringify(x)));
      db.close();
    }
    return { rows: rows.join('\n'), notes: JSON.stringify({ ...localStorage }) };
  });
  await page.close();
  return kept;
}

test('on a shared computer nothing is written down, and the work still reaches Drive', async ({ browser, context, page }) => {
  test.setTimeout(90_000);
  const drive = newDrive();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await fakeGoogle(context, drive);
  await importFile(page, sampleCourse, 'Networking basics');
  await connect(page);

  const school = await browser.newContext({ baseURL: 'http://localhost:4173/', serviceWorkers: 'block' });
  await fakeGoogle(school, drive);
  const pc = await school.newPage();
  pc.on('pageerror', (e) => errors.push(e.message));
  await pc.goto('./#/settings/section/data');
  await pc.getByTestId('sync-card').getByRole('button', { name: 'Connect on a school or shared computer' }).click();
  await expect(pc.getByText('Shared computer: nothing is saved here.')).toBeVisible();
  await expect(pc.getByTestId('sync-last')).toContainText('Last synced');
  await pc.goto('./#/library');
  await expect(pc.getByRole('heading', { name: 'Networking basics' }).first()).toBeVisible();

  // A backup file would stay behind on it.
  await pc.goto('./#/settings/section/data');
  await expect(pc.getByRole('button', { name: 'Open trash' })).toBeVisible();
  await expect(pc.getByRole('button', { name: 'Download full backup' })).toHaveCount(0);

  // The school sign-in is not even asked for.
  await pc.goto('./#/school');
  await expect(pc.getByText('Connect your school apps on your own phone or computer.')).toBeVisible();
  await expect(pc.locator('input[type="password"]')).toHaveCount(0);

  // A course added here goes up by itself.
  await importFile(pc, kindsCourse, 'New question kinds');
  await expect.poll(() => driveCourses(drive), { timeout: 30_000 }).toEqual(['networking-basics', 'new-kinds']);

  const during = await keptBy(school);
  for (const mine of ['networking-basics', 'new-kinds', 'learner@example.com', 'fake-token', 'refresh-code']) {
    expect(during.rows).not.toContain(mine);
    expect(during.notes).not.toContain(mine);
  }

  await pc.getByRole('button', { name: 'Finish' }).first().click();
  await expect(pc.getByText('Your Courseify data is gone from this computer.')).toBeVisible();
  await expect(pc.getByRole('link', { name: 'Sign out of Google' })).toBeVisible();
  await pc.goto('./#/library');
  await expect(pc.getByRole('main').getByRole('heading', { name: 'New question kinds' })).toHaveCount(0);
  await pc.goto('./#/settings/section/data');
  await expect(pc.getByTestId('sync-card').getByRole('button', { name: 'Connect Google Drive' })).toBeVisible();
  const after = await keptBy(school);
  for (const mine of ['networking-basics', 'new-kinds', 'learner@example.com', 'fake-token']) expect(after.rows + after.notes).not.toContain(mine);
  await school.close();
  expect(errors).toEqual([]);
});

test('a reload on a shared computer signs out, and an idle one empties itself', async ({ context, page }) => {
  const drive = newDrive();
  await fakeGoogle(context, drive);
  await page.clock.install();
  await page.goto('./#/settings/section/data');
  const shared = async () => {
    await page.goto('./#/settings/section/data');
    await page.getByTestId('sync-card').getByRole('button', { name: 'Connect on a school or shared computer' }).click();
    await expect(page.getByTestId('sync-last')).toContainText('Last synced');
  };
  page.on('dialog', (d) => void d.accept());
  await shared();
  await page.reload();
  await expect(page.getByTestId('sync-card').getByRole('button', { name: 'Connect Google Drive' })).toBeVisible();

  await shared();
  await page.clock.runFor('19:00');
  await expect(page.getByText('Shared computer: nothing is saved here.')).toBeVisible();
  await page.clock.runFor('02:00');
  await expect(page.getByText('Your Courseify data is gone from this computer.')).toBeVisible();
});

test('a computer used without thinking of it can be emptied later', async ({ context, page }) => {
  const drive = newDrive();
  await fakeGoogle(context, drive);
  await importFile(page, sampleCourse, 'Networking basics');
  await connect(page);
  await page.evaluate(() => localStorage.setItem('other-page', 'stays'));
  await importFile(page, kindsCourse, 'New question kinds');
  await page.goto('./#/settings/section/data');
  page.on('dialog', (d) => void d.accept());
  await Promise.all([page.waitForEvent('load'), page.getByTestId('sync-card').getByRole('button', { name: 'Disconnect and delete everything here' }).click()]);
  await expect(page).toHaveURL(/#\/home$/);
  // The last course was saved to Drive first.
  expect(driveCourses(drive)).toEqual(['networking-basics', 'new-kinds']);
  await page.goto('./#/settings/section/data');
  await expect(page.getByTestId('sync-card').getByRole('button', { name: 'Connect Google Drive' })).toBeVisible();
  const kept = await keptBy(context);
  for (const mine of ['networking-basics', 'new-kinds', 'learner@example.com', 'fake-token']) expect(kept.rows + kept.notes).not.toContain(mine);
  expect(kept.notes).toContain('stays');
});

/** A pretend relay with one school. What was asked is noted. */
async function fakeSchool(context: BrowserContext) {
  const asked: string[] = [];
  const day = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  await context.route('https://courseify-school.vercel.app/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'POST') asked.push(path);
    const json = (body: unknown) => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }, json: body });
    if (path === '/untis/schools') return json({ schools: [{ server: 'erato.webuntis.com', school: 'bk-nord', name: 'BK Nord', address: 'Bonn' }], more: false });
    if (path === '/untis/key') return json({ key: 'GEZDGNBVGY3TQOJQ' });
    if (path === '/untis/fetch') return json({ lessons: [{ day, start: '07:45', end: '09:15', subject: 'Robotics', room: 'W12' }], tasks: [], events: [] });
    return json({ ok: true });
  });
  return { asked, day };
}

test('a school connected on the PC works on the phone with the code, and Drive never holds the key', async ({ browser, context, page }) => {
  test.setTimeout(90_000);
  const drive = newDrive();
  const inDrive = () => gunzipSync(drive.file!.bytes).toString('utf8');
  await fakeGoogle(context, drive);
  const { day } = await fakeSchool(context);
  await connect(page);
  await page.goto('./#/school');
  await page.getByLabel('Name or town of your school').fill('BK Nord Bonn');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /BK Nord/ }).click();
  await page.getByLabel('User name').fill('max');
  await page.getByLabel('Password').fill('geheim-1');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByTestId('school-app')).toContainText('BK Nord');
  await page.getByRole('button', { name: 'Use on my other devices' }).click();
  const code = (await page.getByTestId('school-code').textContent())!;
  await syncNow(page);
  expect(inDrive()).toContain('"schoolLocked"');
  for (const secret of ['GEZDGNBVGY3TQOJQ', 'geheim-1', code, code.replaceAll('-', ''), 'bk-nord']) expect(inDrive()).not.toContain(secret);

  const other = async () => {
    const c = await browser.newContext({ baseURL: 'http://localhost:4173/', serviceWorkers: 'block' });
    await fakeGoogle(c, drive);
    return { c, p: await c.newPage(), relay: await fakeSchool(c) };
  };

  // The phone shows the timetable at once, and fetches by itself after the code.
  const phone = await other();
  await connect(phone.p);
  await phone.p.goto(`./#/calendar/${day}`);
  await expect(phone.p.getByText('Robotics').first()).toBeVisible();
  await phone.p.goto('./#/school');
  await phone.p.getByLabel('Code').fill('ABCD-EFGH-JKMN-PQRS');
  await phone.p.getByRole('button', { name: 'Unlock' }).click();
  await expect(phone.p.getByRole('alert')).toContainText('This code does not fit.');
  expect(phone.relay.asked).toEqual([]);
  await phone.p.getByLabel('Code').fill(code.toLowerCase().replaceAll('-', ' '));
  await phone.p.getByRole('button', { name: 'Unlock' }).click();
  await expect(phone.p.getByTestId('school-app')).toContainText('BK Nord');
  await expect.poll(() => phone.relay.asked).toContain('/untis/fetch');
  await phone.p.reload();
  await expect(phone.p.getByTestId('school-app')).toHaveCount(1);
  await expect(phone.p.getByTestId('school-code')).toHaveText(code);

  // The school's computer shows the day, but neither the sign-in nor a place for the code.
  const pc = await other();
  await pc.p.goto('./#/settings/section/data');
  await pc.p.getByTestId('sync-card').getByRole('button', { name: 'Connect on a school or shared computer' }).click();
  await expect(pc.p.getByTestId('sync-last')).toContainText('Last synced');
  await pc.p.goto(`./#/calendar/${day}`);
  await expect(pc.p.getByText('Robotics').first()).toBeVisible();
  await pc.p.goto('./#/school');
  await expect(pc.p.getByText('Connect your school apps on your own phone or computer.')).toBeVisible();
  await expect(pc.p.getByLabel('Code')).toHaveCount(0);
  expect(pc.relay.asked).toEqual([]);
  await pc.c.close();

  // Disconnected on the phone, it is gone on the PC too.
  await phone.p.getByRole('button', { name: /^Disconnect Untis/ }).click();
  await syncNow(phone.p);
  await syncNow(page);
  await page.goto('./#/school');
  await expect(page.getByLabel('Name or town of your school')).toBeVisible();
  await expect(page.getByTestId('school-app')).toHaveCount(0);

  // Connected and shared again, then taken out of Drive: from now on each device decides for itself.
  await page.getByLabel('Name or town of your school').fill('BK Nord Bonn');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /BK Nord/ }).click();
  await page.getByLabel('User name').fill('max');
  await page.getByLabel('Password').fill('geheim-1');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByTestId('school-app')).toContainText('BK Nord');
  await syncNow(page);
  await syncNow(phone.p);
  await phone.p.goto('./#/school');
  await expect(phone.p.getByTestId('school-app')).toContainText('BK Nord');
  await page.goto('./#/school');
  await page.getByRole('button', { name: 'Take it out of Google Drive' }).click();
  await syncNow(page);
  await syncNow(phone.p);
  await phone.p.goto('./#/school');
  await expect(phone.p.getByTestId('school-code')).toHaveCount(0);
  await phone.p.getByRole('button', { name: /^Disconnect Untis/ }).click();
  await expect(phone.p.getByTestId('school-app')).toHaveCount(0);
  await syncNow(phone.p);
  await syncNow(page);
  await syncNow(page);
  await page.goto('./#/school');
  await expect(page.getByTestId('school-app')).toContainText('BK Nord');
  await page.goto(`./#/calendar/${day}`);
  await expect(page.getByText('Robotics').first()).toBeVisible();
  await phone.c.close();
});

test('one person is one player on every device, also when both had joined before', async ({ browser, context, page }) => {
  test.setTimeout(90_000);
  const drive = newDrive();
  const env = { DB: memoryDb(), ORIGINS: 'http://localhost:4173' };
  let ip = 0;
  const board = (c: BrowserContext) =>
    c.route('https://courseify-leaderboard.muneebmussawer.workers.dev/**', async (route) => {
      const r = route.request();
      const res = await handle(new Request(r.url(), { method: r.method(), headers: { ...r.headers(), 'CF-Connecting-IP': `10.1.1.${ip++ % 250}` }, body: r.postData() ?? undefined }), env);
      await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
    });
  const players = async () => (await env.DB.prepare('SELECT tag FROM players').all<{ tag: string }>()).results.map((r) => r.tag);
  const join = async (p: Page) => {
    await p.goto('./#/profile');
    await p.locator('.cf-lb-mine').getByTestId('lb-join').click();
    const sheet = p.getByRole('dialog');
    await sheet.getByLabel('Name on the leaderboard').fill('Muneeb');
    await sheet.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(sheet).toBeHidden();
  };
  const device = async () => {
    const c = await browser.newContext({ baseURL: 'http://localhost:4173/', serviceWorkers: 'block' });
    await fakeGoogle(c, drive);
    await board(c);
    return c.newPage();
  };
  await fakeGoogle(context, drive);
  await board(context);

  // Both joined before Drive was connected: two players.
  const phone = await device();
  await join(page);
  await join(phone);
  expect(await players()).toHaveLength(2);
  await connect(page);
  await connect(phone);
  // Now one, and the PC follows.
  await expect.poll(players).toHaveLength(1);
  await syncNow(phone);
  await syncNow(page);
  const [tag] = await players();
  for (const p of [page, phone]) {
    await p.goto('./#/profile');
    await expect(p.locator('.cf-lb-mine')).toContainText(`Muneeb#${tag}`);
  }

  // A tablet that said "Not now" before it was connected doesn't undo that, and finds the account by itself.
  const tablet = await device();
  await tablet.goto('./#/profile');
  await tablet.locator('.cf-lb-mine').getByTestId('lb-join').click();
  await expect(tablet.getByRole('dialog')).toContainText('Already on the leaderboard on another device?');
  await tablet.getByRole('dialog').getByRole('button', { name: 'Not now' }).click();
  await connect(tablet);
  await tablet.goto('./#/profile');
  await expect(tablet.locator('.cf-lb-mine')).toContainText(`Muneeb#${tag}`);
  await syncNow(tablet);
  await syncNow(page);
  await page.goto('./#/profile');
  await expect(page.locator('.cf-lb-mine')).toContainText(`Muneeb#${tag}`);
  expect(await players()).toEqual([tag]);
  await phone.context().close();
  await tablet.context().close();
});

test('a photo in a note reaches the other device', async ({ browser, context, page }) => {
  const drive = newDrive();
  await fakeGoogle(context, drive);
  await connect(page);
  await page.goto('./#/notes');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 60;
    return canvas.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByLabel('New note').fill('The board in Maths');
  await page.getByRole('combobox', { name: 'Subject' }).fill('Maths');
  await page.locator('.cf-note-new input[type="file"]').setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByTestId('subject-note').getByRole('button', { name: 'Open photo 1' })).toBeVisible();
  await syncNow(page);
  expect(drive.photos.size).toBe(1);
  // A JPEG, whole from its first byte to its last.
  const [sent] = [...drive.photos.values()];
  expect([sent![0], sent![1], sent!.at(-2), sent!.at(-1)]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  await syncNow(page);
  expect(drive.photos.size).toBe(1);

  const other = await browser.newContext({ baseURL: 'http://localhost:4173/', serviceWorkers: 'block', storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'courseify.settingsWhole', value: '1' }, { name: 'courseify.newsSeen', value: VERSION }] }] } });
  await fakeGoogle(other, drive);
  const pc = await other.newPage();
  await pc.goto('./#/home');
  await connect(pc);
  await pc.goto('./#/notes');
  await expect(pc.getByTestId('subject-note').getByRole('button', { name: 'Open photo 1' })).toBeVisible();
  await other.close();
});

test('news read on one device does not open again on the other', async ({ context, page }) => {
  await fakeGoogle(context, newDrive());
  const old = () => page.evaluate(() => {
    localStorage.setItem('courseify.newsSeen', '1.100.0');
    localStorage.removeItem('courseify.newsRead');
  });
  const dialog = page.getByRole('dialog', { name: 'What\'s new' });
  await connect(page);
  await old();
  await page.goto('./#/home');
  await page.reload();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Got it' }).click();
  await syncNow(page);
  // The same app without its own note, as on a second device: Drive says it was read.
  await old();
  await page.goto('./#/home');
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('courseify.newsRead'))).toBe(VERSION);
  await page.waitForTimeout(1500);
  await expect(dialog).toHaveCount(0);
});
