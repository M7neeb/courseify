// Cloudflare Worker that lets Courseify talk to WebUntis, IServ and calendar links, which don't answer
// a web page from another address. It passes a sign-in on, reads the answer, and forgets both:
// nothing is stored or logged. Moodle answers the app directly and never comes through here.

import { formFields, readExercises, readIservCalendar } from '../../src/core/school/iserv.ts';
import { SchoolError, type SchoolData, type SchoolLesson, type SchoolProblem } from '../../src/core/school/types.ts';
import { isUntisServer, readExams, readHomework, readRpcLessons, readSchools, readWeek, untisData } from '../../src/core/school/untis.ts';

const ORIGINS = ['https://m7neeb.github.io', 'http://localhost:5173', 'http://localhost:4173'];
const MAX_BODY = 4_000;
const MAX_ANSWER = 3_000_000;
const TIMEOUT = 15_000;
const STATUS: Record<SchoolProblem, number> = { login: 401, two_factor: 401, address: 400, unreachable: 502, format: 502, relay: 500 };

type Fetch = typeof fetch;
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const text = (v: unknown, max = 200): string => (typeof v === 'string' && v.length <= max ? v : '');
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** A public web address over https: no numbers, ports or names that only exist inside a network. */
export function publicHost(host: string): boolean {
  return host.length <= 200 && /^(?!-)([a-z0-9-]+\.)+[a-z]{2,}$/i.test(host) && !/\.(local|localhost|internal|intranet|lan|home|arpa|test|invalid|onion)$/i.test(host) && !/(^|\.)workers\.dev$/i.test(host);
}

async function read(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let out = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.byteLength;
    if (size > MAX_ANSWER) {
      void reader.cancel();
      throw new SchoolError('format');
    }
    out += decoder.decode(value, { stream: true });
  }
}

/** One visit to a school's server, with the cookies it hands out on the way. */
class Visit {
  private cookies = new Map<string, string>();
  private readonly go: Fetch;
  private readonly allowed: (host: string) => boolean;
  constructor(go: Fetch, allowed: (host: string) => boolean) {
    this.go = go;
    this.allowed = allowed;
  }
  has(name: string) {
    return this.cookies.has(name);
  }
  set(name: string, value: string) {
    this.cookies.set(name, value);
  }
  async open(address: string, init: { body?: string; type?: string } = {}): Promise<{ url: URL; body: string; status: number }> {
    let url = new URL(address);
    let { body } = init;
    for (let hop = 0; hop < 8; hop++) {
      if (url.protocol !== 'https:' || url.port || !this.allowed(url.hostname)) throw new SchoolError('address');
      const headers: Record<string, string> = { Accept: '*/*', 'User-Agent': 'Mozilla/5.0 (compatible; Courseify)' };
      if (this.cookies.size > 0) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
      if (body !== undefined) headers['Content-Type'] = init.type ?? 'application/json';
      let res: Response;
      try {
        res = await this.go(url.href, { method: body === undefined ? 'GET' : 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
      } catch {
        throw new SchoolError('unreachable');
      }
      for (const line of res.headers.getSetCookie()) {
        const [, name, value] = /^([^=;\s]+)=([^;]*)/.exec(line) ?? [];
        if (name) this.cookies.set(name, value ?? '');
      }
      const next = res.status >= 300 && res.status < 400 ? res.headers.get('Location') : null;
      if (!next) return { url, status: res.status, body: await read(res) };
      void res.body?.cancel();
      url = new URL(next, url);
      body = undefined;
    }
    throw new SchoolError('unreachable');
  }
  async json(address: string, init: { body?: string } = {}): Promise<unknown> {
    const { body, status } = await this.open(address, init);
    try {
      return JSON.parse(body);
    } catch {
      throw new SchoolError(status === 401 || status === 403 ? 'login' : status >= 500 ? 'unreachable' : 'format');
    }
  }
}

// ---------- WebUntis ----------

const rpc = (method: string, params: unknown) => JSON.stringify({ id: 'courseify', method, params, jsonrpc: '2.0' });
/** Unknown school; anything else in answer to a sign-in means it was refused. */
const NO_SCHOOL = -8500;

function refused(answer: unknown): SchoolError | null {
  const error = obj(obj(answer).error);
  if (Object.keys(error).length === 0) return null;
  return new SchoolError(error.code === NO_SCHOOL ? 'address' : 'login');
}

async function untisSchools(go: Fetch, input: Obj): Promise<unknown> {
  const search = text(input.search, 100).trim();
  if (search.length < 3) return { schools: [] };
  const answer = await new Visit(go, isUntisServer).json('https://schoolsearch.webuntis.com/schoolquery2', { body: rpc('searchSchool', [{ search }]) });
  // An error here means too many schools fit.
  return { schools: readSchools(answer).slice(0, 25), more: 'error' in obj(answer) };
}

function untisPlace(input: Obj): { base: string; school: string } {
  const [server, school] = [text(input.server), text(input.school)];
  if (!isUntisServer(server) || !school) throw new SchoolError('address');
  return { base: `https://${server}/WebUntis`, school };
}

/** Swaps name and password for the key that the phone app uses from then on. */
async function untisKey(go: Fetch, input: Obj): Promise<unknown> {
  const { base, school } = untisPlace(input);
  const [userName, password] = [text(input.user), text(input.password)];
  if (!userName || !password) throw new SchoolError('login');
  const answer = await new Visit(go, isUntisServer).json(`${base}/jsonrpc_intern.do?m=getAppSharedSecret&school=${encodeURIComponent(school)}&v=i2.2`, { body: rpc('getAppSharedSecret', [{ userName, password }]) });
  const problem = refused(answer);
  if (problem) throw problem;
  const key = text(obj(answer).result);
  if (!key) throw new SchoolError('login');
  return { key };
}

async function untisFetch(go: Fetch, input: Obj): Promise<SchoolData> {
  const { base, school } = untisPlace(input);
  const [user, otp] = [text(input.user), text(input.code)];
  if (!user || !/^\d{6}$/.test(otp) || !isDay(input.from) || !isDay(input.to)) throw new SchoolError('login');
  const visit = new Visit(go, isUntisServer);
  visit.set('schoolname', `"_${btoa(String.fromCharCode(...new TextEncoder().encode(school)))}"`);
  const answer = await visit.json(`${base}/jsonrpc_intern.do?m=getUserData2017&school=${encodeURIComponent(school)}&v=i2.2`, {
    body: rpc('getUserData2017', [{ auth: { clientTime: Number(input.time) || Date.now(), user, otp } }])
  });
  const problem = refused(answer);
  if (problem) throw problem;
  if (!visit.has('JSESSIONID')) throw new SchoolError('login');
  const who = obj(obj(obj(answer).result).userData);
  const personId = Number(who.elemId);
  const type = ({ CLASS: 1, TEACHER: 2, STUDENT: 5 } as Record<string, number>)[text(who.elemType)] ?? 5;

  const plain = (day: string) => day.replace(/-/g, '');
  const range = `startDate=${plain(input.from)}&endDate=${plain(input.to)}`;
  // Schools switch single parts off; what is there still counts.
  const quiet = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  const timetable = async (): Promise<SchoolLesson[]> => {
    if (!Number.isInteger(personId) || personId <= 0) return [];
    const mondays = [0, 7, 14].map((n) => {
      const d = new Date(`${input.today && isDay(input.today) ? input.today : input.from}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    });
    const weeks = await Promise.all(mondays.map((date) => quiet(visit.json(`${base}/api/public/timetable/weekly/data?elementType=${type}&elementId=${personId}&date=${date}&formatId=1`))));
    const lessons = weeks.map((w) => readWeek(w, personId));
    if (lessons.some((l) => l !== null)) return lessons.flatMap((l) => l ?? []);
    const last = new Date(`${mondays[2]}T12:00:00Z`);
    const options = { element: { id: personId, type }, startDate: plain(mondays[0]!), endDate: plain(last.toISOString().slice(0, 10)), showSubstText: true, showLsText: true, subjectFields: ['name', 'longname'], roomFields: ['name'] };
    return readRpcLessons(await quiet(visit.json(`${base}/jsonrpc.do?school=${encodeURIComponent(school)}`, { body: rpc('getTimetable', { options }) })));
  };
  // Marks are only there where the school shows them to pupils; asking for them must not cost the dates.
  const exams = async () => {
    const ask = (marks: boolean) => quiet(visit.json(`${base}/api/exams?${range}&klasseId=-1&withGrades=${marks}`));
    const first = await ask(true);
    return readExams(first).length > 0 ? first : ask(false);
  };
  const [lessons, homework, tests] = await Promise.all([timetable(), quiet(visit.json(`${base}/api/homeworks/lessons?${range}`)), exams()]);
  await quiet(visit.open(`${base}/jsonrpc.do?school=${encodeURIComponent(school)}`, { body: rpc('logout', {}) }));
  return untisData(lessons, [...readHomework(homework), ...readExams(tests)]);
}

// ---------- IServ ----------

/** Some of its pages only say where to go next, inside the page. */
async function settle(visit: Visit, address: string, init?: { body: string; type: string }) {
  let page = await visit.open(address, init);
  for (let i = 0; i < 4; i++) {
    const next = /<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*url\s*=\s*'?([^"'>]+)/i.exec(page.body)?.[1];
    if (!next || '_password' in formFields(page.body)) break;
    page = await visit.open(new URL(next.replace(/&amp;/g, '&'), page.url).href);
  }
  return page;
}

async function iservFetch(go: Fetch, input: Obj): Promise<SchoolData> {
  const host = text(input.server).toLowerCase();
  const [user, password] = [text(input.user), text(input.password)];
  if (!publicHost(host)) throw new SchoolError('address');
  if (!user || !password) throw new SchoolError('login');
  if (!isDay(input.from) || !isDay(input.to)) throw new SchoolError('format');
  const visit = new Visit(go, (h) => h === host);
  const base = `https://${host}/iserv`;
  const page = await settle(visit, `${base}/`);
  const fields = formFields(page.body);
  if (!('_password' in fields)) throw new SchoolError('address');
  const signedIn = await settle(visit, page.url.href, { type: 'application/x-www-form-urlencoded', body: new URLSearchParams({ ...fields, _username: user, _password: password }).toString() });
  if (signedIn.url.pathname.includes('/twofactor') || signedIn.body.includes('two_factor_login_form')) throw new SchoolError('two_factor');
  // The sign-in page again: it was refused.
  if ('_password' in formFields(signedIn.body)) throw new SchoolError('login');
  // One more page finishes the sign-in on newer servers.
  const start = await settle(visit, `${base}/`);
  if ('_password' in formFields(start.body)) throw new SchoolError('login');
  const quiet = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  const [feed, exercises] = await Promise.all([quiet(visit.json(`${base}/calendar/feed/calendar-multi?start=${input.from}&end=${input.to}`)), quiet(visit.open(`${base}/exercise`))]);
  await quiet(visit.open(`${base}/auth/logout`));
  if (feed === null && exercises === null) throw new SchoolError('format');
  const calendar = readIservCalendar(feed);
  return { lessons: [], events: calendar.events, tasks: [...calendar.tasks, ...readExercises(exercises?.body ?? '')] };
}

// ---------- calendar links ----------

async function link(go: Fetch, input: Obj): Promise<unknown> {
  let url: URL;
  try {
    url = new URL(text(input.url, 1000).replace(/^webcals?:/i, 'https:'));
  } catch {
    throw new SchoolError('address');
  }
  const { body, status } = await new Visit(go, publicHost).open(url.href);
  if (status === 401 || status === 403) throw new SchoolError('login');
  // Only calendars are handed on, or this would fetch any page for anyone.
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(body)) throw new SchoolError('address');
  return { ics: body };
}

const ROUTES: Record<string, (go: Fetch, input: Obj) => Promise<unknown>> = {
  '/untis/schools': untisSchools,
  '/untis/key': untisKey,
  '/untis/fetch': untisFetch,
  '/iserv/fetch': iservFetch,
  '/link': link
};

/** Whether this server gets through to WebUntis at all: from some networks it does not. Looked up every ten minutes, a no every minute. */
let untisSeen: { at: number; ok: boolean } | null = null;
async function untisOpen(go: Fetch, now: number): Promise<boolean> {
  if (!untisSeen || now - untisSeen.at > (untisSeen.ok ? 600_000 : 60_000)) {
    const ok = await untisSchools(go, { search: 'Berufskolleg' }).then(() => true, () => false);
    untisSeen = { at: now, ok };
  }
  return untisSeen.ok;
}

export interface Env {
  /** Cloudflare's own counter: so many calls a minute from one address. */
  LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

export async function handle(request: Request, env: Env = {}, go: Fetch = fetch): Promise<Response> {
  const origin = request.headers.get('Origin') ?? '';
  const known = ORIGINS.includes(origin);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...(known ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {})
  };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  const path = new URL(request.url).pathname;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method === 'GET' && path === '/health') return reply(200, { ok: true, untis: await untisOpen((...args) => go(...args), Date.now()) });
  const route = Object.hasOwn(ROUTES, path) ? ROUTES[path] : undefined;
  if (request.method !== 'POST' || !known) return reply(403, { error: 'relay' });
  if (!route) return reply(404, { error: 'relay' });
  // Nobody may try out passwords through this.
  if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success) return reply(429, { error: 'relay' });
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return reply(413, { error: 'relay' });
    return reply(200, await route((...args) => go(...args), obj(JSON.parse(body))));
  } catch (error) {
    // The message of anything unexpected stays here: it could hold part of an address or a name.
    const code: SchoolProblem = error instanceof SchoolError ? error.code : 'relay';
    return reply(STATUS[code], { error: code });
  }
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };
