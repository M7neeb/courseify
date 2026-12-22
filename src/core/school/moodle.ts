// Moodle lets its own phone app in with a token and answers any web page, so the app asks the
// school's Moodle directly. The password is used once, for the token, and not kept.

import { NotThere, Parts } from './parts.ts';
import { dayOf, plain, soundsLikeTest, timeOf } from './text.ts';
import { SchoolError, type CourseItem, type SchoolCourse, type SchoolData, type SchoolEvent, type SchoolNews, type SchoolTask } from './types.ts';

export interface MoodleLogin {
  /** "https://moodle.school.de" or with a folder behind it. */
  site: string;
  token: string;
}

/** What was typed or copied from the address bar, as the address of the Moodle itself. */
export function moodleSite(typed: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`);
    if (!url.hostname.includes('.')) return null;
    const path = url.pathname.replace(/\/(login|my|course|calendar|user|mod)(\/.*)?$/i, '').replace(/\/(index\.php)?$/i, '');
    return `https://${url.host}${path}`;
  } catch {
    return null;
  }
}

type Fetch = typeof fetch;

async function ask(go: Fetch, address: string, fields: Record<string, string>): Promise<unknown> {
  let res: Response;
  try {
    res = await go(address, { method: 'POST', body: new URLSearchParams(fields), signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new SchoolError('unreachable');
  }
  try {
    return await res.json();
  } catch {
    throw new SchoolError(res.ok ? 'format' : 'address');
  }
}

const field = (v: unknown, key: string): unknown => (v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined);

export async function moodleToken(site: string, username: string, password: string, go: Fetch = fetch): Promise<string> {
  const answer = await ask(go, `${site}/login/token.php`, { username, password, service: 'moodle_mobile_app' });
  const token = field(answer, 'token');
  if (typeof token === 'string' && token) return token;
  // The site doesn't let apps in, which no other password changes.
  throw new SchoolError(field(answer, 'errorcode') === 'invalidlogin' ? 'login' : 'address');
}

async function call(go: Fetch, login: MoodleLogin, fn: string, fields: Record<string, string>): Promise<unknown> {
  const answer = await ask(go, `${login.site}/webservice/rest/server.php`, { wstoken: login.token, wsfunction: fn, moodlewsrestformat: 'json', ...fields });
  if (field(answer, 'errorcode') === 'invalidtoken') throw new SchoolError('login');
  return answer;
}

type Obj = Record<string, unknown>;

function detailOf(e: Obj, at: Date): { detail?: string } {
  const detail = [timeOf(at) === '00:00' || timeOf(at) === '23:59' ? '' : timeOf(at), plain(e.description, 400)].filter(Boolean).join('. ');
  return detail ? { detail } : {};
}

export function readMoodle(...answers: unknown[]): SchoolData {
  const tasks = new Map<string, SchoolTask>();
  const events = new Map<string, SchoolEvent>();
  for (const e of answers.flatMap((a) => { const list = field(a, 'events'); return Array.isArray(list) ? (list as (Obj | null)[]) : []; })) {
    const seconds = Number(e?.timesort ?? e?.timestart);
    if (!e || e.id === undefined || !Number.isFinite(seconds) || seconds <= 0) continue;
    const at = new Date(seconds * 1000);
    const id = `moodle-${e.id}`;
    const subject = plain(field(e.course, 'shortname') || field(e.course, 'fullname'), 60);
    const title = plain(e.activityname || e.name, 160);
    if (!title) continue;
    const link = typeof e.url === 'string' && /^https:/.test(e.url) ? { link: e.url } : {};
    // Anything that belongs to an activity has to be done by then; the rest are dates.
    if (typeof e.modulename === 'string' && e.modulename) {
      if (String(e.eventtype ?? '').startsWith('open')) continue;
      // Due at midnight means the evening before.
      tasks.set(id, { id, kind: soundsLikeTest(title) ? 'test' : 'homework', subject, text: title, due: dayOf(new Date(at.getTime() - 60_000)), ...detailOf(e, at), ...link });
    } else if (soundsLikeTest(title)) tasks.set(id, { id, kind: 'test', subject, text: title, due: dayOf(at), ...detailOf(e, at), ...link });
    else {
      const end = new Date((seconds + (Number(e.timeduration) || 0)) * 1000);
      const whole = timeOf(at) === '00:00';
      events.set(id, { id, title: subject ? `${subject}: ${title}` : title, day: dayOf(at), ...(dayOf(end) > dayOf(at) && !(whole && timeOf(end) === '00:00') ? { end: dayOf(end) } : {}), ...(whole ? {} : { start: timeOf(at), ...(end > at ? { endTime: timeOf(end) } : {}) }) });
    }
  }
  return { lessons: [], tasks: [...tasks.values()], events: [...events.values()] };
}

const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === 'object') : []);
const web = (v: unknown): string => (typeof v === 'string' && /^https?:\/\//.test(v) ? v : '');

const FILES = new Set(['resource', 'folder', 'imscp']);
const TO_DO = new Set(['assign', 'quiz', 'workshop', 'lesson', 'scorm', 'h5pactivity', 'hvp', 'feedback', 'choice']);
/** A room can hold hundreds of things; this many are listed. */
const ITEMS = 120;

/** core_course_get_contents: everything in a room that can be opened, by its section. */
export function readContents(raw: unknown): { items: CourseItem[]; news: number[] } | null {
  if (!Array.isArray(raw)) return null;
  const news: number[] = [];
  const items = list(raw).flatMap((section) =>
    list(section.modules).flatMap((m): CourseItem[] => {
      const name = plain(m.name, 160);
      const link = web(m.url);
      if (m.modname === 'forum') news.push(Number(m.instance));
      if (!name || !link || m.uservisible === false) return [];
      const state = field(m.completiondata, 'state');
      const head = plain(section.name, 80);
      return [{ name, link, kind: FILES.has(String(m.modname)) ? 'file' : m.modname === 'url' ? 'link' : TO_DO.has(String(m.modname)) ? 'task' : 'page', ...(head ? { section: head } : {}), ...(state === 1 || state === 2 ? { done: true } : {}) }];
    }));
  return { items: items.slice(0, ITEMS), news };
}

/** gradereport_user_get_grade_items: the mark for each thing, by the page it belongs to, and the one for the course. */
export function readGrades(raw: unknown): { course: string; by: Map<number, string> } {
  const by = new Map<number, string>();
  let course = '';
  for (const g of list(field(list(field(raw, 'usergrades'))[0], 'gradeitems'))) {
    const got = plain(g.gradeformatted, 20);
    if (!got || got === '-') continue;
    const max = Number(g.grademax);
    // "17 / 20", or as it stands when it is a word.
    const mark = /^[\d.,]+$/.test(got) && max > 0 ? `${got.replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '')} / ${max}` : got;
    if (g.itemtype === 'course') course = mark;
    else if (Number(g.cmid) > 0) by.set(Number(g.cmid), mark);
  }
  return { course, by };
}

const cmid = (link: string): number => Number(/[?&]id=(\d+)/.exec(link)?.[1] ?? 0);

/** mod_assign_get_assignments: the ones with a day the calendar leaves out, and what each is about. */
export function readAssignments(raw: unknown): { id: number; cm: number; course: string; name: string; due: number; about: string }[] | null {
  const courses = field(raw, 'courses');
  if (!Array.isArray(courses)) return null;
  return list(courses).flatMap((c) => list(c.assignments).flatMap((a) => (plain(a.name) ? [{ id: Number(a.id), cm: Number(a.cmid), course: plain(c.shortname || c.fullname, 60), name: plain(a.name, 160), due: Number(a.duedate) || 0, about: plain(a.intro, 600) }] : [])));
}

/** mod_assign_get_submission_status: whether it was handed in, and the mark it got. */
export function readSubmission(raw: unknown): { done: boolean; mark: string } {
  const attempt = field(raw, 'lastattempt');
  const sent = [field(field(attempt, 'submission'), 'status'), field(field(attempt, 'teamsubmission'), 'status')].includes('submitted');
  const shown = plain(field(field(raw, 'feedback'), 'gradefordisplay'), 40).replace(/([.,]\d*?)0+(?=\D|$)/g, '$1').replace(/[.,](?=\s|$)/g, '');
  return { done: sent || field(attempt, 'graded') === true, mark: /^-?$/.test(shown) ? '' : shown };
}

/** message_popup_get_popup_notifications */
export function readPopups(raw: unknown): SchoolNews[] | null {
  const all = field(raw, 'notifications');
  if (!Array.isArray(all)) return null;
  return list(all).flatMap((n): SchoolNews[] => {
    const seconds = Number(n.timecreated);
    const title = plain(n.subject || n.smallmessage, 160);
    if (!title || !(seconds > 0)) return [];
    const link = web(n.contexturl);
    const from = plain(n.userfromfullname, 80);
    return [{ id: `moodle-n${n.id}`, kind: 'notice', title, text: plain(n.smallmessage || n.fullmessage, 600), day: dayOf(new Date(seconds * 1000)), ...(from ? { from } : {}), ...(link ? { link } : {}), ...(n.read === false ? { unread: true } : {}) }];
  });
}

/** Runs a few at a time, so a school's server isn't hit by fifty questions at once. */
async function each<T, R>(items: readonly T[], run: (item: T) => Promise<R>, at = 5): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(at, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await run(items[i]!);
    }
  }));
  return out;
}

const ROOMS = 40;
/** Asked one by one, so only the ones that matter now: the latest and those still to come. */
const SUBMISSIONS = 60;

export async function moodleFetch(login: MoodleLogin, now: Date, go: Fetch = fetch): Promise<SchoolData> {
  const site = await call(go, login, 'core_webservice_get_site_info', {});
  const me = String(field(site, 'userid') ?? '');
  const can = new Set(list(field(site, 'functions')).map((f) => String(f.name)));
  /** Null for what this Moodle doesn't let apps do. */
  const ask = async (fn: string, fields: Record<string, string>): Promise<unknown> => {
    if (can.size > 0 && !can.has(fn)) return null;
    const answer = await call(go, login, fn, fields).catch((e: unknown) => {
      if (e instanceof SchoolError && e.code === 'login') throw e;
      return null;
    });
    return field(answer, 'errorcode') ? null : answer;
  };
  const must = async (fn: string, fields: Record<string, string>): Promise<unknown> => {
    const answer = await ask(fn, fields);
    if (answer === null) throw new NotThere(can.size > 0 && !can.has(fn) ? 'not offered' : 'refused');
    return answer;
  };
  const parts = new Parts();

  const month = (n: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + n, 1, 12);
    return ask('core_calendar_get_calendar_monthly_view', { year: String(d.getFullYear()), month: String(d.getMonth() + 1), mini: '1' }).catch(() => null);
  };
  const since = String(Math.floor(now.getTime() / 1000) - 28 * 86_400);
  const [due, ...months] = await Promise.all([ask('core_calendar_get_action_events_by_timesort', { timesortfrom: since, limitnum: '50' }), ...[0, 1, 2, 3, 4].map(month)]);
  if (!Array.isArray(field(due, 'events')) && months.every((m) => m === null)) throw new SchoolError('format');
  const days = months.flatMap((m) => list(field(m, 'weeks')).flatMap((w) => list(w.days)));
  const dated = readMoodle(...days, due);
  parts.list.push({ part: 'calendar', state: 'ok', n: dated.tasks.length + dated.events.length });

  const rooms = (await parts.take('courses', () => must('core_enrol_get_users_courses', { userid: me }), (raw) => (Array.isArray(raw) ? list(raw) : null))).filter((c) => c.hidden !== true && c.visible !== 0 && c.visible !== false).slice(0, ROOMS);
  let forums: number[] = [];
  let reports = 0;
  const read = await each(rooms, async (c): Promise<SchoolCourse> => {
    const id = String(c.id);
    const [contents, report] = await Promise.all([ask('core_course_get_contents', { courseid: id }), ask('gradereport_user_get_grade_items', { courseid: id, userid: me })]);
    const inside = readContents(contents) ?? { items: [], news: [] };
    forums = [...forums, ...inside.news];
    if (report) reports += 1;
    const marks = readGrades(report);
    return { id: `moodle-c${id}`, name: plain(c.fullname || c.shortname, 120), link: `${login.site}/course/view.php?id=${id}`, ...(marks.course ? { mark: marks.course } : {}), items: inside.items.map((x) => (marks.by.has(cmid(x.link)) ? { ...x, mark: marks.by.get(cmid(x.link))! } : x)) };
  });
  parts.list.push({ part: 'materials', state: 'ok', n: read.reduce((n, c) => n + c.items.length, 0) });

  const ids = Object.fromEntries(rooms.map((c, i) => [`courseids[${i}]`, String(c.id)]));
  const assignments = rooms.length === 0 ? [] : await parts.take('assignments', () => must('mod_assign_get_assignments', ids), readAssignments);
  const latest = [...assignments].filter((a) => a.id > 0).sort((a, b) => (b.due || 1e12) - (a.due || 1e12)).slice(0, SUBMISSIONS);
  const states = new Map((await each(latest, async (a) => [a.cm, await ask('mod_assign_get_submission_status', { assignid: String(a.id) })] as const, 6)).flatMap(([cm, raw]) => (raw ? [[cm, readSubmission(raw)] as const] : [])));
  for (const c of read) {
    c.items = c.items.map((x) => {
      const s = x.kind === 'task' ? states.get(cmid(x.link)) : undefined;
      return s ? { ...x, ...(s.done ? { done: true } : {}), ...(s.mark && !x.mark ? { mark: s.mark } : {}) } : x;
    });
  }
  // Where the report of a course is closed to apps, the list of all courses may still say how each stands.
  if (reports === 0) {
    const over = new Map(list(field(await ask('gradereport_overview_get_course_grades', { userid: me }), 'grades')).map((g) => [`moodle-c${g.courseid}`, plain(g.grade, 20)]));
    for (const c of read) {
      const mark = over.get(c.id);
      if (mark && mark !== '-') c.mark = mark;
    }
  }
  const marks = read.reduce((n, c) => n + c.items.filter((x) => x.mark).length + (c.mark ? 1 : 0), 0);
  parts.list.push({ part: 'marks', state: 'ok', n: marks, ...(marks === 0 ? { shape: `reports ${reports} submissions ${states.size} sent ${[...states.values()].filter((x) => x.done).length}` } : {}) });
  const news = await parts.take('notices', () => must('message_popup_get_popup_notifications', { useridto: me, newestfirst: '1', limit: '25', offset: '0' }), readPopups);
  const posts = await parts.take(
    'news',
    async () => {
      if (rooms.length === 0) return [];
      const all = list(await ask('mod_forum_get_forums_by_courses', ids)).filter((f) => f.type === 'news' && forums.includes(Number(f.id))).slice(0, 25);
      return (await each(all, (f) => ask('mod_forum_get_forum_discussions', { forumid: String(f.id), page: '0', perpage: '4' }))).flatMap((x) => list(field(x, 'discussions')));
    },
    (all) => all.flatMap((d): SchoolNews[] => {
      const at = Number(d.timemodified || d.created);
      const title = plain(d.name || d.subject, 160);
      const from = plain(d.userfullname, 80);
      return title && at > 0 ? [{ id: `moodle-d${d.discussion ?? d.id}`, kind: 'news', title, text: plain(d.message, 1500), day: dayOf(new Date(at * 1000)), link: `${login.site}/mod/forum/discuss.php?d=${d.discussion ?? d.id}`, ...(from ? { from } : {}) }] : [];
    })
  );

  // The calendar only knows what is open now. The list of assignments has the rest, and what they are about.
  const about = new Map(assignments.map((a) => [a.cm, a.about]));
  const seen = new Set(dated.tasks.map((x) => cmid(x.link ?? '')));
  const from = Number(since);
  const extra = assignments.filter((a) => a.due > from && !seen.has(a.cm)).map((a): SchoolTask => {
    const at = new Date(a.due * 1000 - 60_000);
    const done = states.get(a.cm)?.done || read.some((c) => c.items.some((x) => x.done && cmid(x.link) === a.cm));
    return { id: `moodle-a${a.cm}`, kind: soundsLikeTest(a.name) ? 'test' : 'homework', subject: a.course, text: a.name, due: dayOf(at), link: `${login.site}/mod/assign/view.php?id=${a.cm}`, ...(a.about ? { detail: a.about } : {}), ...(done ? { done: true } : {}) };
  });
  const known = dated.tasks.map((x): SchoolTask => {
    const cm = cmid(x.link ?? '');
    const more = x.detail ? '' : about.get(cm);
    return { ...x, ...(more ? { detail: more } : {}), ...(states.get(cm)?.done ? { done: true } : {}) };
  });
  return {
    lessons: [],
    tasks: [...known, ...extra],
    events: dated.events,
    courses: read,
    news: [...news, ...posts],
    parts: parts.list
  };
}
