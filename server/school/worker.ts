// Cloudflare Worker that lets Courseify talk to WebUntis, IServ and calendar links, which don't answer
// a web page from another address. It passes a sign-in on, reads the answer, and forgets both:
// nothing is stored or logged. Moodle answers the app directly and never comes through here.

import { feedEntries, formFields, readExercise, readExercises, readIservCalendar, readMails, readNotices } from '../../src/core/school/iserv.ts';
import { NotThere, pageShape, Parts, shapeOf } from '../../src/core/school/parts.ts';
import { subjectKey } from '../../src/core/subjects.ts';
import { SchoolError, type SchoolData, type SchoolEvent, type SchoolProblem, type SchoolTask } from '../../src/core/school/types.ts';
import { isUntisServer, joinLessons, oneOff, readAbsences, readDayNews, readExams, readHolidays, readHomework, readMaster, readMessages, readRpcLessons, readSchools, readWeek, readWeekTests } from '../../src/core/school/untis.ts';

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
  async open(address: string, init: { body?: string; type?: string; headers?: Record<string, string> } = {}): Promise<{ url: URL; body: string; status: number }> {
    let url = new URL(address);
    let { body } = init;
    for (let hop = 0; hop < 8; hop++) {
      if (url.protocol !== 'https:' || url.port || !this.allowed(url.hostname)) throw new SchoolError('address');
      const headers: Record<string, string> = { Accept: '*/*', 'User-Agent': 'Mozilla/5.0 (compatible; Courseify)', ...init.headers };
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
  /** An answer that should be data; the text itself when it is none. */
  async part(address: string, headers?: Record<string, string>): Promise<unknown> {
    const { body, status } = await this.open(address, { headers });
    if (status >= 400) throw new NotThere(String(status));
    try {
      return JSON.parse(body);
    } catch {
      return body;
    }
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
  const today = isDay(input.today) ? input.today : input.from;
  const later = (day: string, n: number) => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const range = `startDate=${plain(input.from)}&endDate=${plain(input.to)}`;
  // Schools switch single parts off; what is there still counts.
  const quiet = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  /** The first of several ways to ask that gives an answer; their codes when none does. */
  const firstOf = async (ways: (() => Promise<unknown>)[], good: (raw: unknown) => boolean): Promise<unknown> => {
    const codes: string[] = [];
    let answer: unknown = null;
    for (const way of ways) {
      const raw = await way().catch((e: unknown) => (codes.push(e instanceof NotThere ? e.message : 'x'), null));
      if (raw !== null && good(raw)) return raw;
      answer ??= raw;
    }
    if (answer === null) throw new NotThere(codes.join(' '));
    return answer;
  };
  const call = (method: string, params: unknown) => visit.json(`${base}/jsonrpc.do?school=${encodeURIComponent(school)}`, { body: rpc(method, params) });
  const master = readMaster(answer);
  const parts = new Parts();

  // Last week for looking back, and six ahead: that reaches over any holidays.
  const weeks = [-7, 0, 7, 14, 21, 28, 35, 42].map((n) => later(today, n));
  // The timetable marks tests as well, also at schools that keep the list of exams to themselves.
  let marked: SchoolTask[] = [];
  const lessons = parts.take(
    'timetable',
    async () => {
      if (!Number.isInteger(personId) || personId <= 0) return null;
      const all = await Promise.all(weeks.map((date) => quiet(visit.part(`${base}/api/public/timetable/weekly/data?elementType=${type}&elementId=${personId}&date=${date}&formatId=1`))));
      if (all.some((w) => readWeek(w, personId) !== null)) return { weeks: all, old: null };
      const options = { element: { id: personId, type }, startDate: plain(weeks[0]!), endDate: plain(weeks.at(-1)!), showSubstText: true, showInfo: true, showLsText: true, subjectFields: ['name', 'longname'], roomFields: ['name'], teacherFields: ['name', 'longname'] };
      const old = await quiet(call('getTimetable', { options }));
      return Array.isArray(obj(old).result) ? { weeks: [], old } : all[1] ? { weeks: [all[1]], old: null } : null;
    },
    ({ weeks: all, old }) => {
      if (old) return joinLessons(readRpcLessons(old));
      const read = all.map((w) => readWeek(w, personId, master.teachers));
      marked = oneOff(all.flatMap((w) => readWeekTests(w, personId, master.teachers)));
      return read.some((w) => w !== null) ? joinLessons(read.flatMap((w) => w ?? [])) : null;
    },
    ({ weeks: all }) => shapeOf(all[0], 7)
  );
  const homework = parts.take('homework', () => visit.part(`${base}/api/homeworks/lessons?${range}`), (raw) => (Array.isArray(obj(obj(raw).data).homeworks) ? readHomework(raw) : null));
  // Marks are only there where the school shows them to pupils; asking for them must not cost the dates.
  const exams = `${base}/api/exams?${range}`;
  const tests = parts.take(
    'tests',
    () => firstOf([`${exams}&klasseId=-1&withGrades=true`, `${exams}&withGrades=true`, `${exams}&klasseId=-1&withGrades=false`, `${exams}&studentId=${personId}&klasseId=-1&withGrades=true`].map((address) => () => visit.part(address)), (raw) => readExams(raw).length > 0),
    (raw) => (Array.isArray(obj(obj(raw).data).exams) ? readExams(raw) : null)
  );
  const holidays = parts.take('holidays', async () => (master.holidays.length > 0 ? master.holidays : quiet(call('getHolidays', {})).then((h) => (Array.isArray(obj(h).result) ? readHolidays(obj(h).result) : null))), (h: SchoolEvent[]) => h);
  // The day's news is asked for day by day: today and the next days of school.
  const news = parts.take(
    'news',
    async () => {
      const days = [0, 1, 2, 3].map((n) => later(today, n));
      const all = await Promise.all(days.map(async (day) => ({ day, raw: await quiet(visit.part(`${base}/api/public/news/newsWidgetData?date=${plain(day)}`)) })));
      return all.every((x) => x.raw === null) ? null : all.filter((x) => x.raw !== null);
    },
    (all) => {
      const read = all.map((x) => readDayNews(x.raw, x.day));
      return read.every((x) => x === null) ? null : [...new Map(read.flatMap((x) => x ?? []).reverse().map((n) => [n.id, n])).values()].reverse();
    },
    (all) => shapeOf(all[0]?.raw)
  );
  const messages = parts.take(
    'messages',
    async () => {
      const token = (await visit.open(`${base}/api/token/new`)).body.trim();
      return /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) ? visit.part(`${base}/api/rest/view/v1/messages`, { Authorization: `Bearer ${token}` }) : null;
    },
    readMessages
  );
  const year = `${Number(today.slice(0, 4)) - (today.slice(5) < '08-01' ? 1 : 0)}0801`;
  const absences = parts.take('absences', () => visit.part(`${base}/api/classreg/absences/students?startDate=${year}&endDate=${plain(today)}&studentId=${personId}&excuseStatusId=-1`), readAbsences);
  const [l, h, t, f, n, m, a] = await Promise.all([lessons, homework, tests, holidays, news, messages, absences]);
  await quiet(visit.open(`${base}/jsonrpc.do?school=${encodeURIComponent(school)}`, { body: rpc('logout', {}) }));
  const listed = new Set(t.map((x) => `${x.due} ${subjectKey(x.subject)}`));
  const more = marked.filter((x) => !listed.has(`${x.due} ${subjectKey(x.subject)}`));
  if (marked.length > 0) parts.list.push({ part: 'marked', state: 'ok', n: more.length });
  // Untis hands out the holidays of every school year it knows.
  const near = f.filter((x) => (x.end ?? x.day) >= later(today, -60) && x.day <= later(today, 400));
  const own = parts.list.find((x) => x.part === 'holidays');
  if (own) own.n = near.length;
  return { lessons: l, tasks: [...h, ...t, ...more], events: near, news: [...n, ...m], absences: a, parts: parts.list };
}

// ---------- IServ ----------

/** Some of its pages only say where to go next, inside the page. */
async function settle(visit: Visit, address: string, init?: { body: string; type: string }) {
  let page = await visit.open(address, init);
  for (let i = 0; i < 4; i++) {
    const meta = /<meta\b[^>]*http-equiv\s*=\s*["']?refresh\b[^>]*>/i.exec(page.body)?.[0];
    const next = meta && /url\s*=\s*['"]?([^"'>]+)/i.exec(meta)?.[1];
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
  const origin = `https://${host}`;
  /** A page of its own, or null when IServ sends back to the sign-in or has no such page. */
  const pageAt = async (address: string): Promise<string | null> => {
    const page = await settle(visit, address);
    return page.status >= 400 || '_password' in formFields(page.body) ? null : page.body;
  };
  // The first page asked for also finishes the sign-in for its part of IServ, so it goes ahead of the rest.
  const parts = new Parts();
  const list = await parts.take('exercises', () => pageAt(`${base}/exercise?filter[status]=current`), (body) => readExercises(body, origin), pageShape);
  const past = quiet(pageAt(`${base}/exercise?filter[status]=past`)).then((body) => (body && readExercises(body, origin)) || []);
  const { from } = input;
  const span = `start=${from}&end=${input.to}`;
  const isLogin = (raw: unknown) => (typeof raw === 'string' && '_password' in formFields(raw) ? null : raw);
  const shape = (raw: unknown) => (typeof raw === 'string' ? pageShape(raw) : shapeOf(raw));
  const ajax = { Accept: 'application/json, text/javascript, */*', 'X-Requested-With': 'XMLHttpRequest' };
  const [since, until] = [`${from}T00:00:00.000Z`, `${input.to}T00:00:00.000Z`].map(encodeURIComponent);
  const codes: string[] = [];
  /** Each calendar takes the days in one of two ways, depending on the version. */
  const feed = async (address: string): Promise<unknown> => {
    const and = address.includes('?') ? '&' : '?';
    for (const days of [span, `start=${since}&end=${until}`]) {
      const raw = await visit.part(`${address}${and}${days}`, ajax).then(isLogin, (e: unknown) => (codes.push(e instanceof NotThere ? e.message : 'x'), null));
      if ((feedEntries(raw)?.length ?? 0) > 0) return raw;
      if (raw !== null && days !== span) return raw;
    }
    return null;
  };
  const sources = quiet(visit.part(`${base}/calendar/api/eventsources`, ajax)).then((raw) => feedEntries(raw) ?? []);
  const calendar = parts.take(
    'calendar',
    async () => {
      const all = await feed(`${base}/calendar/feed/calendar-multi`);
      if ((feedEntries(all)?.length ?? 0) > 0) return all;
      // One by one, by the address each calendar gives for itself.
      const own = (await sources).filter((x) => x.type !== 'plugin').flatMap((x) => (URL.canParse(text(x.url, 600), `${base}/`) ? [new URL(text(x.url, 600), `${base}/`)] : [])).filter((u) => u.origin === origin && u.pathname.startsWith('/iserv/calendar/')).slice(0, 12);
      const each = (await Promise.all(own.map((u) => feed(u.href)))).filter((x) => x !== null);
      if (each.length > 0) return each.flatMap((x) => feedEntries(x) ?? []);
      const next = all ?? (await visit.part(`${base}/calendar/api/upcoming?includeSubscriptions=true&limit=100`, ajax).then(isLogin, (e: unknown) => (codes.push(e instanceof NotThere ? e.message : 'x'), null)));
      if (next === null) throw new NotThere(`${codes.join(' ')} own ${own.length}`);
      return next;
    },
    feedEntries,
    shape
  );
  // Holidays, exam plans and the like are calendars of their own. They answer an unfamiliar question with
  // an empty list, so an empty one is asked again the way IServ's own page does: with the school's local
  // time, and for six weeks at a time.
  const extra = sources.then(async (list) => {
    const plugins = list.filter((x) => x.type === 'plugin' && /^[\w-]{1,60}$/.test(text(x.id))).slice(0, 6);
    if (plugins.length === 0) return [];
    const tried: string[] = [];
    const later = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const local = (day: string) => encodeURIComponent(`${day}T00:00:00+01:00`);
    const windows = Array.from({ length: 4 }, (_, i) => [later(from, 14 + i * 42), later(from, 14 + (i + 1) * 42)] as const);
    const ofPlugin = async (x: Obj): Promise<Obj[] | null> => {
      const id = text(x.id);
      const given = text(x.url, 600) && URL.canParse(text(x.url, 600), `${base}/`) ? new URL(text(x.url, 600), `${base}/`) : null;
      const usual = `${base}/calendar/feed/plugin?plugin=${id}`;
      const addresses = [...new Set([given && given.origin === origin && given.pathname.startsWith('/iserv/') ? given.href : usual, usual])];
      const notes: string[] = [];
      let answered = false;
      const ask = async (address: string, start: string, end: string): Promise<Obj[]> => {
        const raw = await visit.part(`${address}${address.includes('?') ? '&' : '?'}start=${start}&end=${end}`, ajax).then(isLogin, (e: unknown) => (notes.push(e instanceof NotThere ? e.message : 'x'), null));
        const entries = feedEntries(raw);
        if (entries) answered = true;
        return entries ?? [];
      };
      for (const address of addresses) {
        for (const [start, end] of [[from, input.to!.toString()], [since!, until!], [local(from), local(input.to!.toString())]] as const) {
          const found = await ask(address, start, end);
          if (found.length > 0) return found;
        }
        const pieces = (await Promise.all(windows.map(([start, end]) => ask(address, local(start), local(end))))).flat();
        if (pieces.length > 0) return pieces;
      }
      tried.push([id, given ? given.pathname.replace(/\/iserv\//, '') : 'no address', ...new Set(notes)].join(' '));
      return answered ? [] : null;
    };
    const found = await parts.take(
      'calendars',
      async () => (await Promise.all(plugins.map((x) => ofPlugin(x).catch(() => null)))).filter((x) => x !== null),
      (feeds) => feeds.flat()
    );
    const own = parts.list.find((x) => x.part === 'calendars');
    if (own && tried.length > 0) own.shape = `${plugins.map((x) => text(x.id)).join(' ')} | empty: ${tried.join(', ')}`;
    // The exam plan has a page as well. Its form is not known yet, so for now only that is noted.
    if (tried.some((x) => x.startsWith('exam-plan'))) await parts.take('examplan', async () => pageAt(`${base}/exam-plan`).then((body) => { if (body === null) throw new NotThere('no page'); return body; }), () => null, pageShape);
    return found;
  });
  const notices = parts.take('notices', async () => isLogin(await visit.part(`${base}/user/api/notifications`)), (raw) => readNotices(raw, origin), shape);
  const mails = parts.take(
    'mail',
    async () => {
      const newer = await quiet(visit.part(`${base}/mail/api/v2/account/${encodeURIComponent(`${user}@${host}`)}/message?mailbox[]=SU5CT1g&limit=25&offset=0&sort=date&order=desc`, { 'X-ISERV-CSRF-PROTECTION': 'yes pls' }));
      return readMails(newer, origin) ? newer : isLogin(await visit.part(`${base}/mail/api/message/list?path=INBOX&length=25&start=0&order[column]=date&order[dir]=desc`));
    },
    (raw) => readMails(raw, origin),
    shape
  );
  const open = list.filter((x) => !x.done && x.due >= from).slice(0, 12);
  const details = Promise.all(open.map(async (x) => [x.id, readExercise((await quiet(pageAt(x.link!))) ?? '')] as const));
  const [a, b, c, d, e, detail] = await Promise.all([calendar, extra, notices, mails, past, details]);
  await quiet(visit.open(`${base}/auth/logout`));
  if (parts.list.every((x) => x.state !== 'ok')) throw new SchoolError('format');
  const told = new Map(detail);
  const tasks = new Map<string, SchoolTask>([...e, ...list].map((x) => [x.id, told.get(x.id) ? { ...x, detail: told.get(x.id)! } : x]));
  const dates = readIservCalendar([...a, ...b]);
  // The calendar shows the exercises once more.
  const known = new Set([...tasks.values()].map((x) => `${x.text} ${x.due}`));
  return { lessons: [], events: dates.events.filter((x) => !known.has(`${x.title} ${x.end ?? x.day}`)), tasks: [...tasks.values(), ...dates.tasks.filter((x) => !known.has(`${x.text} ${x.due}`))], news: [...c, ...d], parts: parts.list };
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
  if (request.method === 'GET' && path === '/health') return reply(200, { ok: true });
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
