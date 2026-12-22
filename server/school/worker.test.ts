import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, publicHost, type Env } from './worker.ts';

const APP = 'https://m7neeb.github.io';
type Seen = { url: URL; method: string; body: string; cookie: string };

/** The relay in front of a pretend school server. */
function relay(answer: (r: Seen) => { status?: number; body?: unknown; headers?: [string, string][] }, env: Env = {}) {
  const seen: Seen[] = [];
  const go = (async (url: string, init: RequestInit) => {
    const r = { url: new URL(url), method: init.method ?? 'GET', body: String(init.body ?? ''), cookie: new Headers(init.headers).get('Cookie') ?? '' };
    seen.push(r);
    const { status = 200, body = '', headers = [] } = answer(r);
    return new Response(status >= 300 && status < 400 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  const call = async (path: string, data: unknown, origin = APP) => {
    const res = await handle(new Request(`https://school.test${path}`, { method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': '10.0.0.1' }, body: typeof data === 'string' ? data : JSON.stringify(data) }), env, go);
    return { status: res.status, body: (await res.json()) as any, headers: res.headers };
  };
  return { call, seen };
}

const untis = { server: 'erato.webuntis.com', school: 'bk nord', user: 'max', code: '123456', time: 1, from: '2026-12-15', to: '2027-03-01', today: '2026-12-22' };

function untisServer({ url, body, cookie }: Seen) {
  if (body.includes('getUserData2017')) {
    if (!body.includes('"otp":"123456"')) return { body: { error: { code: -8504, message: 'bad credentials' } } };
    const masterData = { holidays: [{ id: 1, name: 'WF', longName: 'Weihnachtsferien', startDate: '2026-12-23', endDate: '2027-01-06' }], teachers: [{ id: 3, name: 'MUE', lastName: 'Müller' }] };
    return { body: { result: { userData: { elemType: 'STUDENT', elemId: 42 }, masterData } }, headers: [['Set-Cookie', 'JSESSIONID=abc; Path=/WebUntis; HttpOnly']] as [string, string][] };
  }
  if (!cookie.includes('JSESSIONID=abc')) return { status: 403, body: 'no' };
  if (url.pathname.endsWith('/weekly/data')) {
    const day = Number(url.searchParams.get('date')!.replace(/-/g, ''));
    return { body: { data: { result: { data: { elements: [{ type: 3, id: 7, longName: 'Mathematik' }, { type: 2, id: 3, name: 'MUE' }], elementPeriods: { 42: [{ date: day, startTime: 730, endTime: 815, elements: [{ type: 3, id: 7 }, { type: 2, id: 3 }] }] } } } } } };
  }
  if (url.pathname.endsWith('/homeworks/lessons')) return { body: { data: { homeworks: [{ id: 5, lessonId: 9, dueDate: 20261223, text: 'S. 43' }], lessons: [{ id: 9, subject: 'Mathe' }] } } };
  if (url.pathname.endsWith('/exams')) return { status: 403, body: 'switched off' };
  if (url.pathname.endsWith('/newsWidgetData')) return { body: { data: { messagesOfDay: [{ id: 8, subject: 'Mensa', text: '<b>zu</b> am Freitag' }] } } };
  if (url.pathname.endsWith('/token/new')) return { body: 'aa.bb.cc' };
  if (url.pathname.endsWith('/v1/messages')) return { body: { incomingMessages: [{ id: 4, subject: 'Praktikum', contentPreview: 'Bitte Mappe', sentDateTime: '2026-12-20T10:00:00', isMessageRead: false, sender: { displayName: 'Frau Müller' } }] } };
  if (url.pathname.endsWith('/absences/students')) return { body: { data: { absenceList: [{ studentName: 'Max Geheim', reason: 'krank' }] } } };
  return { body: {} };
}

test('Untis: weeks, homework, holidays, news and messages; what is switched off or unknown is said', async () => {
  const r = relay(untisServer);
  const { status, body } = await r.call('/untis/fetch', untis);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.lessons.length, 8);
  assert.deepEqual([body.lessons[0].day, body.lessons.at(-1).day, body.lessons[0].teacher], ['2026-12-15', '2027-02-02', 'Müller']);
  assert.deepEqual(body.events, [{ id: 'untis-f1', title: 'Weihnachtsferien', day: '2026-12-23', end: '2027-01-06', free: true }]);
  assert.deepEqual(body.news.map((n: any) => [n.kind, n.title, n.text, n.from ?? '']), [['news', 'Mensa', 'zu am Freitag', ''], ['message', 'Praktikum', 'Bitte Mappe', 'Frau Müller']]);
  const state = Object.fromEntries(body.parts.map((p: any) => [p.part, p]));
  assert.deepEqual([state.timetable.state, state.timetable.n, state.tests.state, state.absences.state], ['ok', 8, 'off', 'odd']);
  // What an unknown answer looks like is told, never what is in it.
  assert.equal(state.absences.shape, '{data:{absenceList:[{studentName:string,reason:string}]}}');
  assert.deepEqual(body.tasks.map((x: any) => x.id), ['untis-h5']);
  assert.ok(r.seen.every((x) => x.url.hostname === 'erato.webuntis.com'));
  assert.ok(r.seen.at(-1)!.body.includes('logout'));
});

test('Untis: a refused code, an unknown school and a foreign address are told apart', async () => {
  assert.deepEqual((await relay(untisServer).call('/untis/fetch', { ...untis, code: '000000' })).body, { error: 'login' });
  assert.deepEqual((await relay(() => ({ status: 404, body: { error: { code: -8500 } } })).call('/untis/fetch', untis)).body, { error: 'address' });
  const r = relay(untisServer);
  assert.deepEqual((await r.call('/untis/fetch', { ...untis, server: 'evil.example' })).body, { error: 'address' });
  assert.equal(r.seen.length, 0);
});

test('Untis: the password is swapped for the key of the phone app', async () => {
  const r = relay(({ body }) => ({ body: body.includes('"password":"right"') ? { result: 'GEZDGNBVGY3TQOJQ' } : { error: { code: -8504 } } }));
  const ask = (password: string) => r.call('/untis/key', { server: untis.server, school: untis.school, user: 'max', password });
  assert.deepEqual((await ask('right')).body, { key: 'GEZDGNBVGY3TQOJQ' });
  const wrong = await ask('wrong');
  assert.deepEqual([wrong.status, wrong.body], [401, { error: 'login' }]);
});

function iservServer({ url, method, body, cookie }: Seen): { status?: number; body?: unknown; headers?: [string, string][] } {
  const inside = cookie.includes('IServSession=in');
  if (url.pathname === '/iserv/' && !inside) return { status: 302, headers: [['Location', '/iserv/auth/login?next=1'], ['Set-Cookie', 'IServAuth=1; Secure']] };
  if (url.pathname === '/iserv/auth/login') {
    const form = '<form><input type="hidden" name="_csrf" value="t&amp;k"><input name="_username"><input type="password" name="_password"></form>';
    if (method === 'GET') return { body: form };
    const f = new URLSearchParams(body);
    if (f.get('_password') === 'two') return { status: 302, headers: [['Location', '/iserv/auth/twofactor/confirm']] };
    return f.get('_csrf') === 't&k' && f.get('_username') === 'max' && f.get('_password') === 'right' ? { body: '<meta http-equiv="refresh" content="0;url=/iserv/done">' } : { body: form };
  }
  if (url.pathname === '/iserv/done') return { body: 'ok', headers: [['Set-Cookie', 'IServSession=in']] };
  if (!inside && !url.pathname.startsWith('/iserv/auth/')) return { status: 302, headers: [['Location', '/iserv/auth/login?next=2']] };
  if (url.pathname === '/iserv/calendar/feed/calendar-multi') return { body: { '/max/home': [{ id: 'a', title: 'Elternabend', start: '2027-01-12T19:00:00+01:00' }], '/school': [{ uid: 'x', title: 'Essay', start: '2027-01-08' }] } };
  if (url.pathname === '/iserv/calendar/api/eventsources') return { body: [{ id: 'holiday', type: 'plugin' }, { id: '/max/home', type: 'cal' }] };
  if (url.pathname === '/iserv/calendar/feed/plugin') return { body: [{ id: 'h', title: 'Winterferien', start: '2026-12-23', end: '2027-01-07', allDay: true }] };
  if (url.pathname === '/iserv/exercise') return { body: url.search.includes('past') ? '<p>Keine Aufgaben</p>' : '<table id="crud-table"><tr><td><a href="/iserv/exercise/show/1">Essay</a></td><td>08.01.2027</td></tr></table>' };
  if (url.pathname === '/iserv/exercise/show/1') return { body: '<table><tr><th>Beschreibung:</th><td><p>Zwei Seiten &uuml;ber Berlin</p></td></tr></table>' };
  if (url.pathname === '/iserv/user/api/notifications') return { body: { status: 'success', data: { count: 1, notifications: [{ id: 3, title: 'Neue Aufgabe', content: 'Essay', date: '2026-12-20T10:00:00+01:00', url: '/iserv/exercise/show/1' }] } } };
  if (url.pathname.includes('/mail/api/v2/')) return { status: 404 };
  if (url.pathname === '/iserv/mail/api/message/list') return { body: { data: [{ uid: 9, subject: 'Hallo', from: { personal: 'Herr Klein' }, date: 1797760000, seen: false }] } };
  return { body: 'home' };
}

test('IServ: signs in through its pages, reads calendar and exercises, and signs out', async () => {
  const input = { server: 'schule.de', user: 'max', password: 'right', from: '2026-12-15', to: '2027-03-01' };
  const r = relay(iservServer);
  const { body } = await r.call('/iserv/fetch', input);
  assert.deepEqual(body.events?.map((e: any) => [e.title, e.day, e.end, e.free]), [['Elternabend', '2027-01-12', undefined, undefined], ['Winterferien', '2026-12-23', '2027-01-06', true]], JSON.stringify(body));
  // Once, though the calendar has it too, and with what there is to do.
  assert.deepEqual(body.tasks?.map((x: any) => [x.text, x.detail, x.link]), [['Essay', 'Zwei Seiten über Berlin', 'https://schule.de/iserv/exercise/show/1']]);
  assert.deepEqual(body.news.map((n: any) => [n.kind, n.title, n.from ?? '', n.link]), [['notice', 'Neue Aufgabe', '', 'https://schule.de/iserv/exercise/show/1'], ['message', 'Hallo', 'Herr Klein', 'https://schule.de/iserv/mail']]);
  assert.ok(body.parts.every((p: any) => p.state === 'ok'), JSON.stringify(body.parts));
  assert.equal(r.seen.at(-1)!.url.pathname, '/iserv/auth/logout');
  assert.deepEqual((await relay(iservServer).call('/iserv/fetch', { ...input, password: 'wrong' })).body, { error: 'login' });
  assert.deepEqual((await relay(iservServer).call('/iserv/fetch', { ...input, password: 'two' })).body, { error: 'two_factor' });
  assert.deepEqual((await relay(() => ({ body: 'some page' })).call('/iserv/fetch', input)).body, { error: 'address' });
});

test('a link gives back calendars only, and never leads into a private network', async () => {
  const cal = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR';
  assert.deepEqual((await relay(() => ({ body: cal })).call('/link', { url: 'webcal://schule.de/x.ics' })).body, { ics: cal });
  assert.deepEqual((await relay(() => ({ body: '<html>' })).call('/link', { url: 'https://schule.de/' })).body, { error: 'address' });
  for (const url of ['http://schule.de/x', 'https://127.0.0.1/x', 'https://localhost/x', 'https://schule.de:8443/x', 'https://nas.local/x', 'https://a.workers.dev/x', 'nonsense']) {
    const r = relay(() => ({ body: cal }));
    assert.deepEqual((await r.call('/link', { url })).body, { error: 'address' }, url);
    assert.equal(r.seen.length, 0, url);
  }
  // A public address that sends on to a private one is followed no further.
  const r = relay(() => ({ status: 302, headers: [['Location', 'https://10.0.0.1/']] }));
  assert.deepEqual((await r.call('/link', { url: 'https://schule.de/x' })).body, { error: 'address' });
  assert.equal(r.seen.length, 1);
  assert.ok(publicHost('moodle.schule.nrw') && !publicHost('schule') && !publicHost('2130706433'));
});

test('only the app may ask, only so often, and errors give nothing away', async () => {
  const r = relay(untisServer);
  assert.equal((await r.call('/untis/fetch', untis, 'https://evil.example')).status, 403);
  assert.equal((await r.call('/nothing', {})).status, 404);
  assert.equal((await r.call('/link', 'x'.repeat(5000))).status, 413);
  assert.deepEqual((await r.call('/link', '{"password":"secret')).body, { error: 'relay' });
  assert.equal((await r.call('/link', {})).headers.get('Cache-Control'), 'no-store');
  assert.equal((await relay(untisServer, { LIMIT: { limit: async () => ({ success: false }) } }).call('/untis/fetch', untis)).status, 429);
  const down = await handle(new Request('https://school.test/link', { method: 'POST', headers: { Origin: APP }, body: '{"url":"https://schule.de/x"}' }), {}, (async () => { throw new TypeError('secret detail'); }) as unknown as typeof fetch);
  assert.deepEqual([down.status, await down.json()], [502, { error: 'unreachable' }]);
});

test('Untis: exams are asked for in several ways, the timetable helps out, and only near holidays come along', async () => {
  const server = (closed: boolean) => (seen: Seen) => {
    const { url, body } = seen;
    if (body.includes('getUserData2017')) return { body: { result: { userData: { elemType: 'STUDENT', elemId: 42 }, masterData: { holidays: [2019, 2026, 2040].map((y) => ({ id: y, longName: 'Ferien', startDate: `${y}-12-23`, endDate: `${y}-12-31` })) } } }, headers: [['Set-Cookie', 'JSESSIONID=abc']] as [string, string][] };
    if (url.pathname.endsWith('/exams')) return closed || url.searchParams.has('klasseId') ? { status: 403, body: 'no' } : { body: { data: { exams: [{ id: 3, examDate: 20270110, startTime: 800, endTime: 900, subject: 'Mathematik', name: 'KA 1' }] } } };
    if (url.pathname.endsWith('/weekly/data')) return { body: { data: { result: { data: { elements: [{ type: 3, id: 7, longName: 'Mathematik' }], elementPeriods: { 42: url.searchParams.get('date') === '2027-01-05' ? [{ lessonId: 1, date: 20270110, startTime: 800, endTime: 900, elements: [{ type: 3, id: 7 }], is: { exam: true } }] : [] } } } } } };
    return { body: {} };
  };
  const open = (await relay(server(false)).call('/untis/fetch', untis)).body;
  assert.deepEqual(open.tasks.map((x: any) => x.id), ['untis-e3']);
  assert.deepEqual(open.events.map((x: any) => x.day), ['2026-12-23']);
  const closed = (await relay(server(true)).call('/untis/fetch', untis)).body;
  assert.deepEqual(closed.tasks.map((x: any) => x.id), ['untis-t1-20270110']);
  const part = (name: string) => closed.parts.find((p: any) => p.part === name);
  assert.deepEqual(part('tests'), { part: 'tests', state: 'off', n: 0, shape: '403 403 403 403' });
  assert.deepEqual([part('marked').n, part('holidays').n], [1, 1]);
});

test('IServ: without the common feed each calendar is asked by its own address, never outside the school', async () => {
  const asked: string[] = [];
  const server = (seen: Seen) => {
    asked.push(seen.url.href);
    if (seen.url.pathname === '/iserv/calendar/feed/calendar-multi') return { status: 404 };
    if (seen.url.pathname === '/iserv/calendar/api/eventsources') return { body: [{ id: '/max/home', type: 'cal', url: '/iserv/calendar/feed/calendar?cal=home' }, { id: 'x', type: 'cal', url: 'https://evil.example/iserv/calendar/feed' }, { id: 'holiday', type: 'plugin' }] };
    // This version wants the full time.
    if (seen.url.pathname === '/iserv/calendar/feed/calendar') return { body: seen.url.searchParams.get('start')!.includes('T') ? [{ id: 'a', title: 'Elternabend', start: '2027-01-12T19:00:00+01:00' }] : [] };
    if (seen.url.pathname === '/iserv/calendar/feed/plugin') return { body: [] };
    return iservServer(seen);
  };
  const { body } = await relay(server).call('/iserv/fetch', { server: 'schule.de', user: 'max', password: 'right', from: '2026-12-15', to: '2027-03-01' });
  assert.deepEqual(body.events.map((e: any) => e.title), ['Elternabend']);
  assert.ok(asked.every((x) => x.startsWith('https://schule.de/')));
  assert.equal(body.parts.find((p: any) => p.part === 'calendars').shape, 'holiday | empty: holiday no address');
});

test('IServ: a calendar of its own that stays silent is asked the way its page does', async () => {
  const at = (seen: Seen) => [seen.url.searchParams.get('start')!, seen.url.searchParams.get('end')!] as const;
  const server = (seen: Seen) => {
    if (seen.url.pathname === '/iserv/calendar/api/eventsources') return { body: [{ id: 'exam-plan', type: 'plugin', url: '/iserv/exam-plan/calendar/feed' }, { id: 'exercise', type: 'plugin' }] };
    if (seen.url.pathname === '/iserv/exam-plan/calendar/feed') {
      const [start, end] = at(seen);
      // Local time, and no more than six weeks.
      const weeks = (Date.parse(end) - Date.parse(start)) / 86_400_000;
      return { body: start.endsWith('+01:00') && weeks <= 42 && start <= '2027-01-13' && end > '2027-01-13' ? [{ id: 'k', title: 'Klausur Deutsch', start: '2027-01-13T08:00:00+01:00', end: '2027-01-13T09:30:00+01:00' }] : [] };
    }
    if (seen.url.pathname === '/iserv/calendar/feed/plugin') return { body: [] };
    return iservServer(seen);
  };
  const { body } = await relay(server).call('/iserv/fetch', { server: 'schule.de', user: 'max', password: 'right', from: '2026-11-24', to: '2027-04-21' });
  assert.deepEqual(body.tasks.filter((x: any) => x.kind === 'test').map((x: any) => [x.text, x.due]), [['Klausur Deutsch', '2027-01-13']]);
  const part = (name: string) => body.parts.find((p: any) => p.part === name);
  assert.equal(part('calendars').n, 1);
  assert.equal(part('calendars').shape, 'exam-plan exercise | empty: exercise no address');
  assert.equal(part('examplan'), undefined);
});
