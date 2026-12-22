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
    return { body: { result: { userData: { elemType: 'STUDENT', elemId: 42 } } }, headers: [['Set-Cookie', 'JSESSIONID=abc; Path=/WebUntis; HttpOnly']] as [string, string][] };
  }
  if (!cookie.includes('JSESSIONID=abc')) return { status: 403, body: 'no' };
  if (url.pathname.endsWith('/weekly/data')) {
    const day = Number(url.searchParams.get('date')!.replace(/-/g, ''));
    return { body: { data: { result: { data: { elements: [{ type: 3, id: 7, longName: 'Mathematik' }], elementPeriods: { 42: [{ date: day, startTime: 730, endTime: 815, elements: [{ type: 3, id: 7 }] }] } } } } } };
  }
  if (url.pathname.endsWith('/homeworks/lessons')) return { body: { data: { homeworks: [{ id: 5, lessonId: 9, dueDate: 20261223, text: 'S. 43' }], lessons: [{ id: 9, subject: 'Mathe' }] } } };
  if (url.pathname.endsWith('/exams')) return { status: 403, body: 'switched off' };
  return { body: {} };
}

test('Untis: three weeks, homework, and a part the school switched off does not break the rest', async () => {
  const r = relay(untisServer);
  const { status, body } = await r.call('/untis/fetch', untis);
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(body.lessons.map((l: any) => l.day), ['2026-12-22', '2026-12-29', '2027-01-05']);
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
  if (url.pathname === '/iserv/calendar/feed/calendar-multi') return { body: [{ id: 'a', title: 'Elternabend', start: '2027-01-12T19:00:00+01:00' }] };
  if (url.pathname === '/iserv/exercise') return { body: '<table id="crud-table"><tr><td><a href="/iserv/exercise/show/1">Essay</a></td><td>08.01.2027</td></tr></table>' };
  return { body: 'home' };
}

test('IServ: signs in through its pages, reads calendar and exercises, and signs out', async () => {
  const input = { server: 'schule.de', user: 'max', password: 'right', from: '2026-12-15', to: '2027-03-01' };
  const r = relay(iservServer);
  const { body } = await r.call('/iserv/fetch', input);
  assert.deepEqual([body.events?.[0]?.title, body.tasks?.[0]?.text], ['Elternabend', 'Essay'], JSON.stringify(body));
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

test('it says whether it gets through to Untis', async () => {
  const { handle: fresh } = (await import(`./worker.ts?${Date.now()}`)) as typeof import('./worker.ts');
  const ask = async (go: typeof fetch) => (await fresh(new Request('https://school.test/health'), {}, go)).json();
  // What Cloudflare answers when the other side drops the connection.
  assert.deepEqual(await ask((async () => new Response('error code: 525', { status: 525 })) as unknown as typeof fetch), { ok: true, untis: false });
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
