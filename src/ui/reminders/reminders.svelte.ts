// Reminders on this device: asks the browser for them, lays out the coming two weeks for the service
// worker (src/push) and tells the push server when to wake it. Each device has its own.

import { untrack } from 'svelte';
import { dayKey } from '../../core/activity.ts';
import { endOf } from '../../core/focus.ts';
import { focus } from '../../core/focusStore.svelte.ts';
import { loadEvents } from '../../core/eventsStore.svelte.ts';
import { dayAfter } from '../../core/homework.ts';
import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
import { readPrefs, REMINDER_PREFS, remindersFor, WORDS, type ReminderDay, type ReminderPlan, type ReminderPrefs, type Word } from '../../core/reminders.ts';
import { loadSchool, school } from '../../core/schoolStore.svelte.ts';
import { isShared } from '../../core/shared.ts';
import { app } from '../../core/state.svelte.ts';
import { storage } from '../../core/storage.ts';
import { loadTimetable } from '../../core/timetableStore.svelte.ts';
import { today as clock } from '../../core/today.svelte.ts';
import { t } from '../../i18n/i18n.ts';
import { planWakes, PUSH_KEY, PUSH_URL } from '../../push/config.ts';
import { wakeTimes } from '../../push/wake.ts';
import { dayInfo, plannedName } from '../calendar/day.ts';
import { timedDay } from '../calendar/times.ts';
import { allPlans, taskName } from '../homework/plan.ts';

/** Why there is no switch: not possible here, only from the Home Screen (iPhone), or refused before. */
export type Obstacle = 'none' | 'install' | 'blocked' | 'shared' | 'unsupported';

export const reminders = $state({
  loaded: false,
  on: false,
  prefs: { ...REMINDER_PREFS } as ReminderPrefs,
  busy: false,
  /** The push server could not be reached with the latest plan. */
  behind: false
});

const DAYS = 15;

export function obstacle(): Obstacle {
  if (isShared()) return 'shared';
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (iphone && !installed) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'none';
}

const words = (): Record<Word, string> =>
  Object.fromEntries(WORDS.map((w) => [w, t(`reminder.${w}`, { from: '{from}', to: '{to}', first: '{first}', room: '{room}', now: '{now}', usual: '{usual}', lessons: '{lessons}', tests: '{tests}', tasks: '{tasks}', n: '{n}', h: '{h}', test: '{test}', what: '{what}' })])) as Record<Word, string>;

/** The days as the calendar shows them, times to study included. */
export function layOut(prefs: ReminderPrefs, now: number): ReminderPlan {
  const today = dayKey(new Date(now));
  const plans = allPlans(homework.tasks, today);
  const days: ReminderDay[] = Array.from({ length: DAYS }, (_, i) => {
    const info = dayInfo(dayAfter(today, i), today, plans);
    const timed = timedDay(info, today, now);
    const study = timed.entries.filter((e) => e.kind === 'work' && e.key.startsWith('s:'));
    const names = [...new Set(info.study.filter((s) => s.steps.some((x) => !x.done)).map((s) => plannedName(s.planned)))];
    const minutes = info.study.reduce((n, s) => n + s.steps.reduce((m, x) => m + (x.done ? 0 : x.minutes), 0), 0);
    const first = study[0];
    return {
      day: info.day,
      lessons: $state.snapshot(info.school),
      tests: [...info.tests.filter((x) => !x.done).map(taskName), ...info.exams.map(plannedName)],
      homework: info.homework.filter((x) => !x.done).map(taskName),
      ...(first && first.kind === 'work' && minutes > 0 ? { study: { at: first.from, names, minutes: Math.max(5, Math.round(minutes / 5) * 5) } } : {})
    };
  });
  const ahead = [
    ...homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today).map((x) => ({ name: taskName(x), day: x.due })),
    ...plans.filter((p) => !p.task).map((p) => ({ name: plannedName(p), day: p.due }))
  ].sort((a, b) => a.day.localeCompare(b.day));
  return { prefs: { ...prefs }, days, ahead, words: words() };
}

const subscription = async (): Promise<PushSubscription | null> => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

let sent = '';
// One after the other: a plan on its way must not arrive after "turn off" and sign the device up again.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(run: () => Promise<T>): Promise<T> {
  const next = last.then(run, run);
  last = next.catch(() => {});
  return next;
}

const save = (force = false): Promise<void> => inTurn(() => send(force));
async function send(force: boolean): Promise<void> {
  if (!reminders.on) return;
  const now = new Date();
  const plan = layOut($state.snapshot(reminders.prefs), now.getTime());
  await storage.saveRecord('reminders', plan);
  // Sign-ins refused in the background may be tried again, unless the app itself was refused as well.
  const log = (await storage.getRecord<{ shown?: string[]; told?: string[] }>('reminderLog')) ?? {};
  await storage.saveRecord('reminderLog', { shown: log.shown ?? [], told: log.told ?? [], refused: school.logins.filter((l) => ['login', 'two_factor'].includes(school.state[l.id]?.problem ?? '')).map((l) => l.id) });
  const run = $state.snapshot(focus.run);
  await storage.saveRecord('reminderTimer', run && { at: endOf(run), kind: run.kind, title: run.step ? [run.subject, run.step.title].filter(Boolean).join(': ') : (run.subject ?? '') });
  const wakes = wakeTimes(remindersFor(plan, () => null, now), now, run ? endOf(run) : undefined);
  const key = `${dayKey(now)} ${wakes.join()}`;
  if (!force && key === sent) return;
  let sub = await subscription();
  if (!sub && Notification.permission === 'granted') sub = await subscribe().catch(() => null);
  reminders.behind = !sub || !(await planWakes(sub.toJSON(), wakes));
  if (!reminders.behind) sent = key;
}

async function subscribe(): Promise<PushSubscription> {
  // Where the worker can't be installed, "ready" never comes.
  const registration = await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, fail) => setTimeout(() => fail(new Error('no service worker')), 10_000))]);
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUSH_KEY });
}

/** Must be called straight from a tap: iPhones only ask then. False when it was not allowed. */
export async function startReminders(): Promise<boolean> {
  reminders.busy = true;
  try {
    if ((await Notification.requestPermission()) !== 'granted') return false;
    await subscribe();
    reminders.on = true;
    await storage.saveRecord('reminderPrefs', { ...$state.snapshot(reminders.prefs), on: true });
    await save(true);
    return true;
  } finally {
    reminders.busy = false;
  }
}

export function stopReminders(): Promise<void> {
  if (isShared() || !('serviceWorker' in navigator)) return Promise.resolve();
  reminders.on = false;
  return inTurn(leave);
}

async function leave(): Promise<void> {
  sent = '';
  await storage.saveRecord('reminderPrefs', { ...$state.snapshot(reminders.prefs), on: false });
  await storage.saveRecord('reminders', null);
  const sub = await subscription().catch(() => null);
  if (!sub) return;
  await fetch(`${PUSH_URL}/forget`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON() }), signal: AbortSignal.timeout(8000) }).catch(() => {});
  await sub.unsubscribe().catch(() => false);
}

export async function setReminders(change: Partial<ReminderPrefs>): Promise<void> {
  reminders.prefs = readPrefs({ ...$state.snapshot(reminders.prefs), ...change });
  await storage.saveRecord('reminderPrefs', { ...$state.snapshot(reminders.prefs), on: reminders.on });
}

/** Sends one now, the long way round. */
export async function tryReminder(): Promise<boolean> {
  const sub = await subscription();
  if (!sub) return false;
  return fetch(`${PUSH_URL}/try`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: sub.toJSON() }), signal: AbortSignal.timeout(12_000) }).then((r) => r.ok, () => false);
}

/** Runs with the app: whatever changes in the plan reaches the reminders a moment later. */
export function watchReminders(): () => void {
  if (isShared()) return () => {};
  navigator.serviceWorker?.addEventListener('message', (event) => {
    const href = (event.data as { open?: unknown } | null)?.open;
    if (typeof href === 'string' && href.startsWith(location.origin)) location.hash = new URL(href).hash;
  });
  void (async () => {
    const saved = await storage.getRecord<{ on?: boolean }>('reminderPrefs');
    await Promise.all([loadTasks(), loadEvents(), loadTimetable(), loadSchool().catch(() => {})]);
    reminders.prefs = readPrefs(saved);
    reminders.on = saved?.on === true && obstacle() === 'none' && Notification.permission === 'granted';
    reminders.loaded = true;
  })().catch(() => {});
  return $effect.root(() => {
    // At once: the phone may be locked a second after the timer was started.
    $effect(() => {
      void focus.run?.startedAt;
      if (reminders.loaded && reminders.on) void untrack(() => save()).catch(() => (reminders.behind = true));
    });
    $effect(() => {
      if (!reminders.loaded || !reminders.on || school.busy) return;
      // Reading it all here makes this run again when any of it changes.
      void JSON.stringify(layOut(reminders.prefs, clock.now));
      void app.settings.uiLanguage;
      const timer = setTimeout(() => void save().catch(() => (reminders.behind = true)), 1500);
      return () => clearTimeout(timer);
    });
  });
}
