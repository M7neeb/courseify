// Fetches one school app's data, whichever app it is.

import { dayAfter } from '../homework.ts';
import { isCalendar, readIcs } from './ics.ts';
import { moodleFetch, moodleToken, type MoodleLogin } from './moodle.ts';
import { SchoolError, type SchoolData, type SchoolProblem } from './types.ts';
import { oneTimeCode, type UntisLogin, type UntisSchool } from './untis.ts';

export const SCHOOL_RELAY = 'https://courseify-school.vercel.app';

/** A connection as it is kept on this device. It never goes into a backup or the sync file. */
export type SchoolLogin = { id: string; name: string } & (
  | ({ app: 'untis' } & UntisLogin)
  | ({ app: 'moodle' } & MoodleLogin)
  | { app: 'iserv'; server: string; user: string; password: string }
  | { app: 'link'; url: string; lessons: boolean }
);

const PROBLEMS: readonly SchoolProblem[] = ['login', 'address', 'unreachable', 'two_factor', 'format', 'relay'];

async function relay<T>(path: string, input: unknown, go: typeof fetch, again = true): Promise<T> {
  let res: Response;
  try {
    res = await go(SCHOOL_RELAY + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input), signal: AbortSignal.timeout(45_000) });
  } catch {
    throw new SchoolError('unreachable');
  }
  const body = (await res.json().catch(() => null)) as { error?: SchoolProblem } | null;
  // Now and then WebUntis drops all calls for a few seconds. The next try mostly gets through.
  if (again && !res.ok && body?.error === 'unreachable') return relay(path, input, go, false);
  if (!res.ok || !body) throw new SchoolError(body?.error && PROBLEMS.includes(body.error) ? body.error : 'relay');
  return body as T;
}

/** Whether the server that Untis, IServ and links go through is up. */
export const relayWorks = (go: typeof fetch = fetch): Promise<boolean> => go(`${SCHOOL_RELAY}/health`, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false);

export const findSchools = (search: string, go: typeof fetch = fetch): Promise<{ schools: UntisSchool[]; more: boolean }> => relay('/untis/schools', { search }, go);

export async function untisKey(server: string, school: string, user: string, password: string, go: typeof fetch = fetch): Promise<string> {
  return (await relay<{ key: string }>('/untis/key', { server, school, user, password }, go)).key;
}

export { moodleToken };

/** Homework and tests are asked for this far ahead. */
const AHEAD = 120;

export async function fetchSchool(login: SchoolLogin, now: Date, today: string, go: typeof fetch = fetch): Promise<SchoolData> {
  const range = { from: dayAfter(today, -28), to: dayAfter(today, AHEAD), today };
  switch (login.app) {
    case 'untis': {
      const code = await oneTimeCode(login.key, now.getTime());
      if (!code) throw new SchoolError('login');
      return relay<SchoolData>('/untis/fetch', { server: login.server, school: login.school, user: login.user, code, time: now.getTime(), ...range }, go);
    }
    case 'moodle':
      return moodleFetch(login, now, go);
    case 'iserv':
      return relay<SchoolData>('/iserv/fetch', { server: login.server, user: login.user, password: login.password, ...range }, go);
    case 'link': {
      const { ics } = await relay<{ ics: string }>('/link', { url: login.url }, go);
      if (!isCalendar(ics)) throw new SchoolError('format');
      return readIcs(ics, range.from, range.to, login.lessons);
    }
  }
}
