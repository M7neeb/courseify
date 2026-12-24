// The connections to the school's own apps, refreshed while the app is open. The sign-ins stay on this
// device unless the learner locks them with a code for the others (school/share.ts).

import { dayKey } from './activity.ts';
import type { CalendarEvent } from './events.ts';
import { changeTasks } from './homeworkStore.svelte.ts';
import { changeMarks } from './gradesStore.svelte.ts';
import { dated } from './listRecords.ts';
import { fetchSchool, type SchoolLogin } from './school/connect.ts';
import { keepChanges, whatChanged, type SchoolChange } from './school/news.ts';
import { lessonsAt, readData, readPrivate, takeMarks, takeTasks, type PrivateData } from './school/merge.ts';
import { joinLogins, lockLogins, newCode, oneHoliday, readCode, readLocked, readLogins, readShared, unique, unlockLogins, type LockedLogins } from './school/share.ts';
import { SchoolError, type SchoolAbsence, type SchoolApp, type SchoolCourse, type SchoolData, type SchoolEvent, type SchoolLesson, type SchoolNews, type SchoolProblem, type SchoolTask } from './school/types.ts';
import { subjectsOf } from './subjects.ts';
import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';

/** How old the data may get while someone is looking. */
const FRESH_MS = 20 * 60_000;

export interface SchoolState {
  at: string;
  problem?: SchoolProblem;
  data: SchoolData;
}

/** The code for the locked sign-ins, and which box it last opened. Never leaves the device. */
interface Code {
  code: string;
  at: string;
}

export const school = $state({
  loaded: false,
  busy: false,
  logins: [] as SchoolLogin[],
  /** By app, also from those that are only connected on another device. */
  state: {} as Record<string, SchoolState>,
  locked: null as LockedLogins | null,
  code: null as Code | null,
  /** When the learner last looked at what changed. */
  seen: ''
});

type Omitted<T> = T extends unknown ? Omit<T, 'id'> : never;
export type NewSchoolLogin = Omitted<SchoolLogin>;

let loading: Promise<void> | null = null;
export function loadSchool(): Promise<void> {
  loading ??= read().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function read(): Promise<void> {
  const [logins, saved, locked, code, letters] = await Promise.all([storage.getRecord('schoolLogins'), storage.getRecord('schoolData'), storage.getRecord('schoolLocked'), storage.getRecord<Code>('schoolCode'), storage.getRecord<Record<string, PrivateData>>('schoolPrivate')]);
  const problems = (saved ?? {}) as Record<string, Partial<SchoolState> | undefined>;
  school.logins = readLogins(logins);
  school.state = Object.fromEntries(Object.entries(readShared(saved)).map(([id, s]) => [id, { at: s.at, problem: problems[id]?.problem, data: { ...s.data, ...readPrivate(letters?.[id]) } }]));
  school.locked = readLocked(locked);
  school.code = typeof code?.code === 'string' ? code : null;
  await followBox();
  await followDisconnects();
  school.seen = lastSeen();
  school.loaded = true;
  watch();
}

// A sync brought news from another device. One that is running here has its own copy and saves it after.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (loading) void loading.then(read).catch(() => {});
  });
}

const save = async () => {
  await storage.saveRecord('schoolLogins', $state.snapshot(school.logins));
  const state = $state.snapshot(school.state) as Record<string, SchoolState>;
  const each = <T,>(pick: (s: SchoolState) => T) => Object.fromEntries(Object.entries(state).map(([id, s]) => [id, pick(s)]));
  await storage.saveRecord('schoolData', each((s) => ({ ...s, data: readData(s.data)! })));
  await storage.saveRecord('schoolPrivate', each((s) => readPrivate(s.data)));
};

// Locking takes about a second. A sync that starts meanwhile waits, or it would send the box from before.
let open = 0;
let done: (() => void)[] = [];
async function whole<T>(change: () => Promise<T>): Promise<T> {
  open += 1;
  try {
    return await change();
  } finally {
    open -= 1;
    if (open === 0) {
      for (const go of done) go();
      done = [];
    }
  }
}
export const schoolSettled = (): Promise<void> => (open === 0 ? Promise.resolve() : new Promise((go) => done.push(go)));

// ---------- the learner's other devices ----------

/** Takes over what another device changed in the box. */
async function followBox(): Promise<void> {
  const { code, locked } = school;
  if (!code || !locked || locked.at === code.at) return;
  const logins = locked.box ? await unlockLogins($state.snapshot(locked), code.code) : null;
  // Taken back, or locked with a new code: the sign-ins stay here, but no longer follow.
  school.code = logins ? { code: code.code, at: locked.at } : null;
  if (logins) school.logins = logins;
  await storage.saveRecord('schoolCode', $state.snapshot(school.code));
  await save();
}

/**
 * An app that was disconnected on another device goes here too, even when the box from before that is still in
 * Drive. A device that no longer shares keeps its sign-in, under a new id: the old one stays struck off everywhere.
 */
async function followDisconnects(): Promise<void> {
  const deleted = (await storage.getRecord<Record<string, string>>('tombstones')) ?? {};
  const isGone = (l: SchoolLogin) => !!deleted[`school:${l.id}`];
  if (!school.logins.some(isGone)) return;
  school.logins = school.code ? school.logins.filter((l) => !isGone(l)) : school.logins.map((l) => (isGone(l) ? { ...l, id: dated(new Date()).id } : l));
  for (const id of Object.keys(school.state)) if (deleted[`school:${id}`]) delete school.state[id];
  await save();
}

/** Now, but always after the last change, also when this device's clock is slow. */
const afterBox = (): Date => new Date(Math.max(Date.now(), Date.parse(school.locked?.at ?? '1970-01-01T00:00:00Z') + 1));

async function lock(code: string): Promise<void> {
  school.locked = await lockLogins($state.snapshot(school.logins) as SchoolLogin[], code, afterBox());
  school.code = { code, at: school.locked.at };
  await storage.saveRecord('schoolLocked', $state.snapshot(school.locked));
  await storage.saveRecord('schoolCode', $state.snapshot(school.code));
}

/** Puts the sign-ins into Drive, locked with a new code. */
export const shareSchool = (): Promise<void> => whole(() => lock(newCode()));

export async function stopSharingSchool(): Promise<void> {
  school.locked = { at: afterBox().toISOString(), salt: '', iv: '', box: '' };
  school.code = null;
  await storage.saveRecord('schoolLocked', $state.snapshot(school.locked));
  await storage.saveRecord('schoolCode', null);
}

/** Opens the box from another device. False when the code is wrong. */
export async function openSchool(typed: string): Promise<boolean> {
  const code = readCode(typed);
  const locked = $state.snapshot(school.locked);
  const boxed = code && locked?.box ? await unlockLogins(locked, code) : null;
  if (!code || !locked || !boxed) return false;
  const mine = $state.snapshot(school.logins) as SchoolLogin[];
  school.logins = joinLogins(mine, boxed);
  // The same account connected here before: the one from the box takes its place.
  for (const l of mine) if (!school.logins.some((x) => x.id === l.id)) await forgetState(l.id);
  school.code = { code, at: locked.at };
  await storage.saveRecord('schoolCode', $state.snapshot(school.code));
  await save();
  if (school.logins.length > boxed.length) await whole(() => lock(code));
  watch();
  return true;
}

async function forgetState(id: string): Promise<void> {
  delete school.state[id];
  await storage.forgetSchool(id);
}

async function take(login: SchoolLogin, data: SchoolData): Promise<void> {
  const last = $state.snapshot(school.state[login.id]?.data) as SchoolData | undefined;
  const before = last?.tasks ?? [];
  const now = new Date();
  const deleted = ((await storage.getRecord('tombstones')) ?? {}) as Record<string, string>;
  await changeTasks((tasks) => takeTasks(tasks, data.tasks, before, login.app, deleted, dayKey(now), now, subjectsOf([...allLessons, ...data.lessons].map((l) => l.subject))));
  if (data.tasks.some((x) => x.mark)) await changeMarks((marks) => takeMarks(marks, data.tasks, deleted, now));
  const changes = keepChanges(last?.changes ?? [], whatChanged(last, data, dayKey(now), now), now);
  school.state[login.id] = { at: now.toISOString(), data: { ...data, changes } };
}

/** Connects an app: only kept once it has answered. */
export async function connectSchool(login: NewSchoolLogin): Promise<SchoolData> {
  await loadSchool();
  const now = new Date();
  const full = { ...login, id: dated(now).id } as SchoolLogin;
  const data = await fetchSchool(full, now, dayKey(now));
  await whole(async () => {
    school.logins.push(full);
    await take(full, data);
    await save();
    if (school.code) await lock(school.code.code);
  });
  watch();
  return data;
}

/** Forgets the sign-in, the lessons and the dates. Homework and tests stay: they may be planned or ticked. */
export async function disconnectSchool(id: string): Promise<void> {
  await whole(async () => {
    school.logins = school.logins.filter((l) => l.id !== id);
    await forgetState(id);
    await save();
    if (school.code) await lock(school.code.code);
  });
}

export async function refreshSchool(force = false): Promise<void> {
  if (school.busy || school.logins.length === 0 || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  // Data from before this app asked for everything has no list of parts.
  const old = (l: SchoolLogin) => force || (l.app !== 'link' && !school.state[l.id]?.data.parts?.length && !school.state[l.id]?.problem) || Date.now() - Date.parse(school.state[l.id]?.at ?? '1970-01-01') > FRESH_MS;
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
      // One by one: whoever closes the app during a slow one keeps what the others said.
      await save();
    }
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

const allLessons = $derived(unique(Object.values(school.state).flatMap((s) => s.data.lessons), (l) => `${l.day} ${l.start} ${l.subject} ${l.room}`));

/** The lessons the school app gives for a day, or null when it says nothing about that day. */
export const fetchedLessons = (day: string): SchoolLesson[] | null => lessonsAt(allLessons, day);

/** Who teaches what. */
export const fetchedTeachers = (): Pick<SchoolLesson, 'subject' | 'teacher'>[] => allLessons;

/** Every lesson the school apps know of. */
export const fetchedAll = (): readonly SchoolLesson[] => allLessons;

export const fetchedSubjects = (): { subject: string }[] => allLessons;

/** The holidays a day is in, or undefined. */
export const holidayOn = (day: string): SchoolEvent | undefined => holidays.find((h) => day >= h.day && day <= (h.end ?? h.day));
const dates = $derived(oneHoliday(unique(Object.values(school.state).flatMap((s) => s.data.events), (e) => e.id)));
const holidays = $derived(dates.filter((e) => e.free));
export const schoolHolidays = (): SchoolEvent[] => holidays;

/** Homework and tests as the school has them, old ones and finished ones too. */
export const schoolTasks = (): SchoolTask[] => tasks;
const tasks = $derived(unique(Object.values(school.state).flatMap((s) => s.data.tasks), (x) => x.id));

/** Which app a login is, also for one that is only connected on another device. */
export const appOf = (id: string): SchoolApp | undefined => school.logins.find((l) => l.id === id)?.app;

/** Letters, news and notices, newest first. */
export const schoolNews = (): SchoolNews[] => news;
const news = $derived(unique(Object.values(school.state).flatMap((s) => s.data.news ?? []), (n) => n.id).sort((a, b) => b.day.localeCompare(a.day)));

/** What changed at school lately, newest first, and what of it came in since the learner last looked. */
export const schoolChangeList = (): SchoolChange[] => changes;
const changes = $derived(unique(Object.values(school.state).flatMap((s) => s.data.changes ?? []), (c) => c.id).sort((a, b) => b.at.localeCompare(a.at)));
export const unseenChanges = (): SchoolChange[] => unseen;
const unseen = $derived(changes.filter((c) => c.at > school.seen));

const SEEN = 'courseify.schoolSeen';
export function seeChanges(): void {
  school.seen = new Date().toISOString();
  try {
    localStorage.setItem(SEEN, school.seen);
  } catch {
    /* they count as new again next time */
  }
}
function lastSeen(): string {
  try {
    return localStorage.getItem(SEEN) ?? '';
  } catch {
    return '';
  }
}

export const schoolCourses = (): SchoolCourse[] => rooms;
const rooms = $derived(unique(Object.values(school.state).flatMap((s) => s.data.courses ?? []), (c) => c.id));

export const schoolAbsences = (): SchoolAbsence[] => absences;
const absences = $derived(unique(Object.values(school.state).flatMap((s) => s.data.absences ?? []), (a) => a.id).sort((a, b) => b.day.localeCompare(a.day)));

const PREFIX = 'school:';
export const isFetched = (event: Pick<CalendarEvent, 'id'>): boolean => event.id.startsWith(PREFIX);

export const isHoliday = (event: Pick<CalendarEvent, 'id'>): boolean => holidays.some((h) => PREFIX + h.id === event.id);

const fetched = $derived(
  dates.map((e): CalendarEvent => ({ id: PREFIX + e.id, title: e.title, date: e.day, ...(e.end ? { end: e.end } : {}), ...(e.start ? { start: e.start } : {}), ...(e.endTime ? { endTime: e.endTime } : {}), ...(e.note ? { note: e.note } : {}), createdAt: '', changedAt: '' })
  )
);
export const fetchedEvents = (): CalendarEvent[] => fetched;
