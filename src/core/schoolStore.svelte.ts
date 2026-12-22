// The connections to the school's own apps: kept on this device, refreshed while the app is open.

import { dayKey } from './activity.ts';
import type { CalendarEvent } from './events.ts';
import { changeTasks } from './homeworkStore.svelte.ts';
import { changeMarks } from './gradesStore.svelte.ts';
import { dated } from './listRecords.ts';
import { fetchSchool, type SchoolLogin } from './school/connect.ts';
import { lessonsAt, readData, takeMarks, takeTasks } from './school/merge.ts';
import { SchoolError, type SchoolData, type SchoolLesson, type SchoolProblem } from './school/types.ts';
import { storage } from './storage.ts';

/** How old the data may get while someone is looking. */
const FRESH_MS = 20 * 60_000;

export interface SchoolState {
  at?: string;
  problem?: SchoolProblem;
  data: SchoolData;
}

export const school = $state({ loaded: false, busy: false, logins: [] as SchoolLogin[], state: {} as Record<string, SchoolState> });

const APPS = ['untis', 'moodle', 'iserv', 'link'];
type Omitted<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NewSchoolLogin = Omitted<SchoolLogin>;

let loading: Promise<void> | null = null;
export function loadSchool(): Promise<void> {
  loading ??= (async () => {
    const [logins, saved] = await Promise.all([storage.getRecord('schoolLogins'), storage.getRecord('schoolData')]);
    school.logins = (Array.isArray(logins) ? (logins as SchoolLogin[]) : []).filter((l) => l && typeof l.id === 'string' && APPS.includes(l.app));
    const states = (saved ?? {}) as Record<string, Partial<SchoolState>>;
    school.state = Object.fromEntries(school.logins.flatMap((l) => {
      const data = readData(states[l.id]?.data);
      return data ? [[l.id, { at: states[l.id]?.at, problem: states[l.id]?.problem, data }]] : [];
    }));
    school.loaded = true;
    watch();
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

const save = async () => {
  await storage.saveRecord('schoolLogins', $state.snapshot(school.logins));
  await storage.saveRecord('schoolData', $state.snapshot(school.state));
};

async function take(login: SchoolLogin, data: SchoolData): Promise<void> {
  const before = school.state[login.id]?.data.tasks ?? [];
  const now = new Date();
  const deleted = ((await storage.getRecord('tombstones')) ?? {}) as Record<string, string>;
  await changeTasks((tasks) => takeTasks(tasks, data.tasks, $state.snapshot(before), login.app, deleted, dayKey(now), now));
  if (data.tasks.some((x) => x.mark)) await changeMarks((marks) => takeMarks(marks, data.tasks, deleted, now));
  school.state[login.id] = { at: now.toISOString(), data };
}

/** Connects an app: only kept once it has answered. */
export async function connectSchool(login: NewSchoolLogin): Promise<SchoolData> {
  await loadSchool();
  const now = new Date();
  const full = { ...login, id: dated(now).id } as SchoolLogin;
  const data = await fetchSchool(full, now, dayKey(now));
  school.logins.push(full);
  await take(full, data);
  await save();
  watch();
  return data;
}

/** Forgets the sign-in, the lessons and the dates. Homework and tests stay: they may be planned or ticked. */
export async function disconnectSchool(id: string): Promise<void> {
  school.logins = school.logins.filter((l) => l.id !== id);
  delete school.state[id];
  await save();
}

export async function refreshSchool(force = false): Promise<void> {
  if (school.busy || school.logins.length === 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  const old = (l: SchoolLogin) => force || Date.now() - Date.parse(school.state[l.id]?.at ?? '1970-01-01') > FRESH_MS;
  const due = $state.snapshot(school.logins.filter(old)) as SchoolLogin[];
  if (due.length === 0) return;
  school.busy = true;
  try {
    for (const login of due) {
      try {
        const now = new Date();
        const data = await fetchSchool(login, now, dayKey(now));
        // It may have been disconnected meanwhile.
        if (school.logins.some((l) => l.id === login.id)) await take(login, data);
      } catch (error) {
        const code = error instanceof SchoolError ? error.code : 'format';
        const state = school.state[login.id];
        if (state) state.problem = code;
      }
    }
    await save();
  } finally {
    school.busy = false;
  }
}

let watching = false;
function watch(): void {
  if (typeof window === 'undefined' || school.logins.length === 0) return;
  const look = () => {
    // A sign-in that was refused is not tried again and again: that can lock the account.
    if (document.visibilityState === 'visible' && !school.logins.every((l) => ['login', 'two_factor'].includes(school.state[l.id]?.problem ?? ''))) void refreshSchool();
  };
  look();
  if (watching) return;
  watching = true;
  document.addEventListener('visibilitychange', look);
  window.addEventListener('online', look);
  setInterval(look, 5 * 60_000);
}

const allLessons = $derived(Object.values(school.state).flatMap((s) => s.data.lessons));

/** The lessons the school app gives for a day, or null when it says nothing about that day. */
export const fetchedLessons = (day: string): SchoolLesson[] | null => lessonsAt(allLessons, day);

export const fetchedSubjects = (): { subject: string }[] => allLessons;

const PREFIX = 'school:';
export const isFetched = (event: Pick<CalendarEvent, 'id'>): boolean => event.id.startsWith(PREFIX);

const fetched = $derived(
  Object.values(school.state).flatMap((s) =>
    s.data.events.map((e): CalendarEvent => ({ id: PREFIX + e.id, title: e.title, date: e.day, ...(e.end ? { end: e.end } : {}), ...(e.start ? { start: e.start } : {}), ...(e.endTime ? { endTime: e.endTime } : {}), ...(e.note ? { note: e.note } : {}), createdAt: '', changedAt: '' }))
  )
);
export const fetchedEvents = (): CalendarEvent[] => fetched;
