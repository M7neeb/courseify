// What happens when the phone is woken: look at school, put the reminder together, show it, and ask for the
// next wake-ups. Everything it needs is on the device; nothing of it goes to the push server.

import { dayKey } from '../core/activity.ts';
import { dueNow, readPlan, readTimer, remindersFor, timerReminder, type Reminder } from '../core/reminders.ts';
import { fetchSchool, type SchoolLogin } from '../core/school/connect.ts';
import { lessonsAt, readData } from '../core/school/merge.ts';
import { readLogins } from '../core/school/share.ts';
import { SchoolError, type SchoolData, type SchoolTask } from '../core/school/types.ts';

export interface Store {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
}

export interface WakeLog {
  shown: string[];
  /** Tests and homework already told about. */
  told: string[];
  /** Sign-ins the school refused here: not tried again until the app has been opened. */
  refused?: string[];
}

export interface Wake {
  notes: Reminder[];
  /** The next times, for the push server. */
  wakes: number[];
}

/** iOS gives half a minute; the text has to be up before that. */
const LOOK_MS = 18_000;
const AHEAD_DAYS = 14;
const readLog = (raw: unknown): WakeLog => {
  const l = raw as Partial<WakeLog> | null | undefined;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { shown: list(l?.shown), told: list(l?.told), refused: list(l?.refused) };
};

export async function wake(store: Store, now: Date, look: (login: SchoolLogin, now: Date, today: string) => Promise<SchoolData> = fetchSchool, limit = LOOK_MS): Promise<Wake> {
  const plan = readPlan(await store.get('reminders'));
  if (!plan) return { notes: [], wakes: [] };
  const log = readLog(await store.get('reminderLog'));
  const today = dayKey(now);
  const timer = readTimer(await store.get('reminderTimer'));
  const over = timer ? dueNow([timerReminder(timer, plan.words)], log.shown, now.getTime()) : [];
  // The end of a timer is told at once; school can wait for the next time.
  const logins = over.length > 0 ? [] : readLogins(await store.get('schoolLogins')).filter((l) => !log.refused!.includes(l.id));
  const saved = ((await store.get('schoolData')) ?? {}) as Record<string, { data?: unknown } | undefined>;

  // Each school app on its own: a slow one must not cost the others.
  const fresh: { login: SchoolLogin; data: SchoolData }[] = [];
  const looking = logins.map((login) =>
    look(login, now, today).then(
      (data) => void fresh.push({ login, data }),
      (e: unknown) => void (e instanceof SchoolError && (e.code === 'login' || e.code === 'two_factor') && log.refused!.push(login.id))
    ));
  await Promise.race([Promise.all(looking), new Promise((done) => setTimeout(done, limit))]);

  const lessons = [...fresh].flatMap((x) => x.data.lessons);
  const old = Object.values(saved).flatMap((s) => readData(s?.data)?.lessons ?? []);
  const all = remindersFor(plan, (day) => lessonsAt(lessons, day) ?? lessonsAt(old, day), new Date(now.getTime() - 60 * 60_000), AHEAD_DAYS);
  const due = [...over, ...dueNow(all, log.shown, now.getTime())];
  // The evening one already says what is left to study.
  const evening = due.find((r) => r.id.startsWith('e:'));
  const notes = due.filter((r) => !(evening && r.id.startsWith('s:') && r.at >= evening.at));

  // Something the school put in since the app was last open.
  const news = fresh.flatMap(({ login, data }) => {
    const before = readData(saved[login.id]?.data);
    if (!before) return [];
    const known = new Set([...before.tasks.map((x) => x.id), ...log.told]);
    return data.tasks.filter((x) => !x.done && x.due >= today && !known.has(x.id));
  });
  if (news.length > 0) {
    const line = plan.words.new.replace('{tasks}', news.slice(0, 3).map(nameOf).join(', ') + (news.length > 3 ? ` +${news.length - 3}` : ''));
    if (notes[0]) notes[0] = { ...notes[0], body: [notes[0].body, line].filter(Boolean).join('\n') };
    else notes.push({ id: `n:${news[0]!.id}`, at: now.getTime(), title: line, body: '', href: '#/homework' });
  }
  await store.put('reminderLog', { shown: [...log.shown, ...[...due, ...notes.filter((n) => !due.some((d) => d.id === n.id))].map((n) => n.id)].slice(-60), told: [...log.told, ...news.map((x) => x.id)].slice(-200), refused: log.refused } satisfies WakeLog);
  return { notes, wakes: wakeTimes(all, now, timer?.at) };
}

const nameOf = (x: SchoolTask): string => [x.subject, x.text].filter(Boolean).join(': ');

export const wakeTimes = (all: readonly Reminder[], now: Date, timer?: number): number[] =>
  [...new Set([...all.map((r) => r.at), ...(timer ? [timer] : [])].filter((at) => at > now.getTime() + 90_000))].sort((a, b) => a - b).slice(0, 80);
