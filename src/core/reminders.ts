// What a reminder says and when it is due. The app lays out the coming days; the service worker puts the
// words together at the moment it is woken, with the timetable it has just looked up.

import { dayKey } from './activity.ts';
import { dayAfter } from './homework.ts';
import type { SchoolLesson } from './school/types.ts';
import { dayChange } from './schoolChanges.ts';

export interface ReminderPrefs {
  /** "19:00", or empty for none. */
  evening: string;
  /** Minutes before the first lesson; 0 for none. */
  morning: number;
  /** When it is time to study. */
  study: boolean;
}
export const REMINDER_PREFS: ReminderPrefs = { evening: '19:00', morning: 60, study: true };
export function readPrefs(raw: unknown): ReminderPrefs {
  const p = (raw ?? {}) as Partial<ReminderPrefs>;
  return {
    evening: p.evening === '' || (typeof p.evening === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.evening)) ? p.evening : REMINDER_PREFS.evening,
    morning: p.morning === 0 || MORNINGS.includes(p.morning!) ? p.morning! : REMINDER_PREFS.morning,
    study: typeof p.study === 'boolean' ? p.study : REMINDER_PREFS.study
  };
}

export const MORNINGS = [30, 45, 60, 75, 90, 120];

export interface ReminderDay {
  day: string;
  /** As the app knew them; what is looked up fresh goes first. */
  lessons: SchoolLesson[];
  tests: string[];
  homework: string[];
  study?: { at: string; names: string[]; minutes: number };
}

export interface ReminderPlan {
  prefs: ReminderPrefs;
  days: ReminderDay[];
  /** Tests further ahead, for "in 3 days". */
  ahead: { name: string; day: string }[];
  /** The sentences, in the learner's language. */
  words: Record<Word, string>;
}

export const WORDS = ['tomorrowSchool', 'tomorrowFree', 'todaySchool', 'todayOff', 'starts', 'ends', 'cancelled', 'changed', 'test', 'due', 'inDays', 'oneDay', 'toStudy', 'study', 'studyFor', 'new', 'nothing', 'nothingText', 'week', 'timerOver', 'timerAsk', 'breakOver'] as const;
export type Word = (typeof WORDS)[number];

export interface Reminder {
  id: string;
  at: number;
  title: string;
  body: string;
  href: string;
}

const fill = (text: string, vars: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
const at = (day: string, time: string): number => new Date(`${day}T${time}:00`).getTime();
const daysTo = (from: string, to: string): number => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
/** Three things are read, ten are not. */
const some = (list: readonly string[]): string => (list.length > 3 ? `${list.slice(0, 3).join(', ')} +${list.length - 3}` : list.join(', '));
const on = (lessons: readonly SchoolLesson[]) => lessons.filter((l) => l.state !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start));

/** Days on which a coming test is worth a word the evening before. */
const COUNTDOWN = [1, 2, 3, 7, 14];

export function remindersFor(plan: ReminderPlan, lessonsOn: (day: string) => readonly SchoolLesson[] | null, from: Date, days = 14): Reminder[] {
  const { prefs, words } = plan;
  const say = (word: Word, vars: Record<string, string | number> = {}) => fill(words[word] ?? '', vars);
  const known = new Map(plan.days.map((d) => [d.day, d]));
  const lessonsFor = (day: string) => lessonsOn(day) ?? known.get(day)?.lessons ?? [];
  const today = dayKey(from);
  const out: Reminder[] = [];

  const different = (day: string): string[] => {
    const c = dayChange(day, lessonsFor(day));
    if (!c || c.off) return [];
    const names = (list: SchoolLesson[]) => some(list.map((l) => l.subject));
    return [c.starts ? say('starts', c.starts) : '', c.ends ? say('ends', c.ends) : '', c.cancelled.length > 0 ? say('cancelled', { lessons: names(c.cancelled) }) : '', c.changed.length > 0 ? say('changed', { lessons: names(c.changed) }) : ''].filter(Boolean);
  };

  for (let i = 0; i < days; i++) {
    const day = dayAfter(today, i);
    const mine = known.get(day);
    const lessons = lessonsFor(day);
    const real = on(lessons);

    if (prefs.evening) {
      const next = dayAfter(day);
      const then = known.get(next);
      const school = on(lessonsFor(next));
      const soon = plan.ahead.filter((x) => COUNTDOWN.includes(daysTo(day, x.day)) && x.day > next);
      // On Sunday the week ahead, instead of single tests in it.
      const sunday = new Date(`${day}T12:00:00`).getDay() === 0;
      const week = sunday ? plan.ahead.filter((x) => x.day > day && daysTo(day, x.day) <= 7) : [];
      const load = sunday ? plan.days.filter((d) => d.day > day && daysTo(day, d.day) <= 7).reduce((n, d) => n + (d.study?.minutes ?? 0), 0) : 0;
      const lines = [
        ...(week.length > 0 ? [say('week', { tests: some(week.map((x) => x.name)), h: Math.max(1, Math.round(load / 60)) })] : []),
        ...(then?.tests.length ? [say('test', { tests: some(then.tests) })] : []),
        ...different(next),
        ...(then?.homework.length ? [say('due', { tasks: some(then.homework) })] : []),
        ...soon.filter((x) => !week.includes(x)).slice(0, 2).map((x) => say('inDays', { n: daysTo(day, x.day), test: x.name })),
        ...(mine?.study && at(day, mine.study.at) >= at(day, prefs.evening) ? [say('toStudy', { what: some(mine.study.names), n: mine.study.minutes })] : [])
      ];
      // Holidays with nothing to do stay quiet.
      if (school.length > 0 || lines.some(Boolean)) {
        const title = school.length > 0 ? say('tomorrowSchool', { from: school[0]!.start, to: school.reduce((m, l) => (l.end > m ? l.end : m), ''), first: school[0]!.subject }) : say('tomorrowFree');
        out.push({ id: `e:${next}`, at: at(day, prefs.evening), title, body: lines.filter(Boolean).join('\n'), href: `#/calendar/${next}` });
      }
    }

    if (prefs.morning > 0 && lessons.length > 0) {
      // By the usual first lesson: whoever can sleep longer should know in time.
      const usual = lessons.reduce((m, l) => (l.start < m ? l.start : m), '99:99');
      const lines = [...(mine?.tests.length ? [say('test', { tests: some(mine.tests) })] : []), ...different(day), ...(mine?.homework.length ? [say('due', { tasks: some(mine.homework) })] : [])];
      const first = real[0];
      out.push({
        id: `m:${day}`,
        at: at(day, usual) - prefs.morning * 60_000,
        title: first ? say('todaySchool', { from: first.start, first: first.subject, room: first.room ? ` (${first.room})` : '' }) : say('todayOff'),
        body: lines.join('\n'),
        href: `#/calendar/${day}`
      });
    }

    if (prefs.study && mine?.study) {
      const nearest = plan.ahead.find((x) => x.day >= day && mine.study!.names.some((n) => x.name.startsWith(n) || n.startsWith(x.name)));
      out.push({ id: `s:${day}`, at: at(day, mine.study.at), title: say('study', { what: some(mine.study.names) }), body: [say('studyFor', { n: mine.study.minutes }), nearest && nearest.day > day ? say(daysTo(day, nearest.day) === 1 ? 'oneDay' : 'inDays', { n: daysTo(day, nearest.day), test: nearest.name }) : ''].filter(Boolean).join('\n'), href: `#/calendar/${day}` });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** A running focus timer: a locked phone stops the app, so its end is a reminder as well. */
export interface TimerEnd {
  at: number;
  kind: 'work' | 'break';
  /** What it is for; may be empty. */
  title: string;
}

export function readTimer(raw: unknown): TimerEnd | null {
  const x = raw as Partial<TimerEnd> | null | undefined;
  return x && typeof x.at === 'number' && Number.isFinite(x.at) && (x.kind === 'work' || x.kind === 'break') && typeof x.title === 'string' ? { at: x.at, kind: x.kind, title: x.title } : null;
}

export function timerReminder(timer: TimerEnd, words: ReminderPlan['words']): Reminder {
  const work = timer.kind === 'work';
  return { id: `t:${timer.at}`, at: timer.at, title: (work ? words.timerOver : words.breakOver) ?? 'Courseify', body: work ? [timer.title, timer.title ? words.timerAsk : ''].filter(Boolean).join('. ') : '', href: '#/focus' };
}

/** Woken within this long after its time, a reminder still counts. */
const LATE = 50 * 60_000;
export const dueNow = (all: readonly Reminder[], shown: readonly string[], now: number): Reminder[] => all.filter((r) => r.at <= now + 90_000 && r.at > now - LATE && !shown.includes(r.id));

export function readPlan(raw: unknown): ReminderPlan | null {
  const p = raw as Partial<ReminderPlan> | null | undefined;
  if (!p || !p.prefs || !Array.isArray(p.days) || !Array.isArray(p.ahead) || typeof p.words !== 'object' || !p.words) return null;
  // A plan from before an update lacks the newest words; the rest of it still counts.
  return p as ReminderPlan;
}
