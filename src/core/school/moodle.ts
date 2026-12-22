// Moodle lets its own phone app in with a token and answers any web page, so the app asks the
// school's Moodle directly. The password is used once, for the token, and not kept.

import { dayOf, plain, soundsLikeTest, timeOf } from './text.ts';
import { SchoolError, type SchoolData, type SchoolEvent, type SchoolTask } from './types.ts';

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
    // Anything that belongs to an activity has to be done by then; the rest are dates.
    if (typeof e.modulename === 'string' && e.modulename) {
      if (String(e.eventtype ?? '').startsWith('open')) continue;
      tasks.set(id, { id, kind: soundsLikeTest(title) ? 'test' : 'homework', subject, text: title, due: dayOf(at) });
    } else if (soundsLikeTest(title)) tasks.set(id, { id, kind: 'test', subject, text: title, due: dayOf(at) });
    else {
      const end = new Date((seconds + (Number(e.timeduration) || 0)) * 1000);
      const whole = timeOf(at) === '00:00';
      events.set(id, { id, title: subject ? `${subject}: ${title}` : title, day: dayOf(at), ...(dayOf(end) > dayOf(at) && !(whole && timeOf(end) === '00:00') ? { end: dayOf(end) } : {}), ...(whole ? {} : { start: timeOf(at), ...(end > at ? { endTime: timeOf(end) } : {}) }) });
    }
  }
  return { lessons: [], tasks: [...tasks.values()], events: [...events.values()] };
}

export async function moodleFetch(login: MoodleLogin, now: Date, go: Fetch = fetch): Promise<SchoolData> {
  const from = String(Math.floor(now.getTime() / 1000) - 7 * 86_400);
  const month = (n: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() + n, 1, 12);
    return call(go, login, 'core_calendar_get_calendar_monthly_view', { year: String(d.getFullYear()), month: String(d.getMonth() + 1), mini: '1' }).catch(() => null);
  };
  const [due, ...months] = await Promise.all([call(go, login, 'core_calendar_get_action_events_by_timesort', { timesortfrom: from, limitnum: '50' }), month(0), month(1), month(2)]);
  if (!Array.isArray(field(due, 'events'))) throw new SchoolError('format');
  const days = months.flatMap((m) => { const weeks = field(m, 'weeks'); return Array.isArray(weeks) ? weeks.flatMap((w) => (field(w, 'days') as unknown[] | undefined) ?? []) : []; });
  return readMoodle(...days, due);
}
