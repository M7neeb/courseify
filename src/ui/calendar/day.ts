// Everything the calendar knows about one day.

import { calendar } from '../../core/eventsStore.svelte.ts';
import { eventsOn, type EventOn } from '../../core/events.ts';
import { dayAfter, type Task } from '../../core/homework.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { app } from '../../core/state.svelte.ts';
import { minutesFor } from '../../core/studyPlan.ts';
import { lessonsOn } from '../../core/timetable.ts';
import { timetable } from '../../core/timetableStore.svelte.ts';
import type { SchoolAbsence, SchoolLesson } from '../../core/school/types.ts';
import { dayChange, type DayChange } from '../../core/schoolChanges.ts';
import { fetchedEvents, fetchedLessons, schoolAbsences } from '../../core/schoolStore.svelte.ts';
import { displayTitle } from '../../core/state.svelte.ts';
import { homeworkOn, studyOn, taskName, type Planned, type StudyOn } from '../homework/plan.ts';
import { t } from '../../i18n/i18n.ts';

export interface DayInfo {
  day: string;
  tests: Task[];
  /** Courses with their exam on this day. */
  exams: Planned[];
  events: EventOn[];
  school: SchoolLesson[];
  /** What is different at school, from today on. */
  change: DayChange | null;
  /** When the learner was away. */
  away: SchoolAbsence[];
  homework: Task[];
  /** Homework that is planned for this day. */
  toDo: string[];
  study: StudyOn[];
  minutes: number;
  /** More than the learner has time for on this weekday. */
  full: boolean;
  /** The learner took it off. */
  free: boolean;
}

/** What the school app says about a day, else the learner's own timetable. */
export function schoolOn(day: string, today: string): SchoolLesson[] {
  const fetched = fetchedLessons(day);
  if (fetched) return fetched;
  return day >= today && day >= app.settings.schoolBack ? lessonsOn(timetable.hours, day).map(({ start, end, subject, room }) => ({ day, start, end, subject, room })) : [];
}

export function dayInfo(day: string, today: string, plans: readonly Planned[]): DayInfo {
  const due = homework.tasks.filter((x) => x.due === day);
  const events = eventsOn([...calendar.events, ...fetchedEvents()], day);
  const study = studyOn(plans, day);
  const minutes = study.reduce((n, s) => n + s.minutes, 0);
  const school = schoolOn(day, today);
  return {
    day,
    tests: due.filter((x) => x.kind === 'test'),
    exams: plans.filter((p) => !p.task && p.due === day),
    events,
    school,
    change: day >= today ? dayChange(day, school) : null,
    away: schoolAbsences().filter((a) => a.day <= day && (a.end ?? a.day) >= day),
    homework: due.filter((x) => x.kind === 'homework'),
    toDo: homeworkOn(plans, day),
    study,
    minutes,
    full: minutes > minutesFor(app.settings.studyTime, day, app.settings.studyToday),
    // School holidays are no reason not to study; days the learner took off are.
    free: eventsOn(calendar.events, day).some((x) => x.event.free)
  };
}

export const isEmpty = (d: DayInfo): boolean => d.tests.length + d.exams.length + d.events.length + d.school.length + d.homework.length + d.toDo.length + d.study.length + d.away.length === 0;

/** When school begins and ends, and how many subjects there are: a double lesson is hard to count. */
export function schoolSpan(d: DayInfo): { from: string; to: string; n: number } | null {
  const on = d.school.filter((l) => l.state !== 'cancelled');
  return on.length === 0 ? null : { from: on.reduce((m, l) => (l.start < m ? l.start : m), '99'), to: on.reduce((m, l) => (l.end > m ? l.end : m), ''), n: new Set(on.map((l) => l.subject)).size };
}

export const schoolText = (d: DayInfo): string => {
  const s = schoolSpan(d);
  return s ? t(s.n === 1 ? 'times.schoolOverOne' : 'times.schoolOver', s) : '';
};

/** What is different at school, short enough for a small box: "off", "from 09:20", "until 12:40", "M is off". */
export function changeText({ off, starts, ends, cancelled }: DayChange, short: (subject: string) => string): string {
  if (off) return t('calendar.chip.off');
  if (starts) return t('calendar.from', { time: starts.now });
  if (ends) return t('calendar.to', { time: ends.now });
  return cancelled.length > 0 ? t('calendar.chip.cancelled', { subject: short(cancelled[0]!.subject) }) : '';
}

export const plannedName = (p: Planned): string => (p.task ? taskName(p.task) : p.course ? displayTitle(p.course) : '');

/** "16:00–17:30", "from 16:00" on the first of several days, or nothing for a whole day. */
export function eventTime({ event, first, last }: EventOn, day: string): string {
  if (!event.start) return '';
  if (first === last) return event.endTime ? `${event.start}–${event.endTime}` : event.start;
  if (day === first) return t('calendar.from', { time: event.start });
  return day === last && event.endTime ? t('calendar.to', { time: event.endTime }) : '';
}

export interface Line {
  kind: 'test' | 'event' | 'homework' | 'school' | 'study';
  key: string;
  text: string;
  /** The same without its kind and subject. */
  name: string;
  subject?: string;
  time: string;
  done?: boolean;
  /** Part of something that lasts several days. */
  open?: boolean;
}

/** A day in a few words, the most important first. */
export function lines(d: DayInfo): Line[] {
  const lessons = d.school.filter((l) => l.state !== 'cancelled');
  const school = lessons.length > 0 ? [{ kind: 'school' as const, key: 'school', name: '', text: [...new Set(lessons.map((l) => l.subject))].join(', '), time: `${lessons[0]!.start}–${lessons.reduce((m, l) => (l.end > m ? l.end : m), '')}` }] : [];
  return [
    ...d.tests.map((x) => ({ kind: 'test' as const, key: x.id, text: `${t('homework.kind.test')}: ${taskName(x)}`, name: x.text || x.subject, subject: x.subject, time: '', done: !!x.done })),
    ...d.exams.map((x) => ({ kind: 'test' as const, key: x.key, text: `${t('calendar.exam')}: ${plannedName(x)}`, name: plannedName(x), subject: x.course?.subject, time: '' })),
    ...d.events.filter((x) => !eventTime(x, d.day)).map((x) => ({ kind: 'event' as const, key: x.event.id, text: x.event.title, name: x.event.title, time: '' })),
    ...[...school, ...d.events.filter((x) => eventTime(x, d.day)).map((x) => ({ kind: 'event' as const, key: x.event.id, text: x.event.title, name: x.event.title, time: eventTime(x, d.day), open: x.first !== x.last }))].sort((a, b) => a.time.localeCompare(b.time)),
    ...d.homework.map((x) => ({ kind: 'homework' as const, key: x.id, text: taskName(x), name: x.text || x.subject, subject: x.subject, time: '', done: !!x.done })),
    ...(d.minutes > 0 ? [{ kind: 'study' as const, key: 'study', name: '', text: t('calendar.study', { time: duration(d.minutes) }), time: '' }] : [])
  ];
}

/** "45 min" or "1 h 10 min", in steps of five because it is an estimate. */
export function duration(minutes: number): string {
  const n = Math.max(5, Math.round(minutes / 5) * 5);
  if (n < 60) return t('calendar.min', { n });
  return n % 60 === 0 ? t('calendar.h', { h: n / 60 }) : t('calendar.hmin', { h: Math.floor(n / 60), n: n % 60 });
}

const locale = () => (app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB');
const format = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00`).toLocaleDateString(locale(), options);
export const longDay = (day: string): string => format(day, { weekday: 'long', day: 'numeric', month: 'long' });
export const monthName = (day: string): string => format(day, { month: 'long', year: 'numeric' });
export const shortWeekday = (day: string): string => format(day, { weekday: 'short' }).replace('.', '');
export const shortDate = (day: string): string => format(day, { day: 'numeric', month: 'short' });

/** "11 – 17 Jan", with both months where a week has two. */
export function weekText(first: string): string {
  const last = dayAfter(first, 6);
  return `${first.slice(0, 7) === last.slice(0, 7) ? `${Number(first.slice(8))}${app.settings.uiLanguage === 'de' ? '.' : ''}` : shortDate(first)} – ${shortDate(last)}`;
}

/** What a screen reader says for a day in the grid. */
export const dayLabel = (d: DayInfo, today: string): string => [d.day === today ? t('homework.today') : '', longDay(d.day), d.change ? changeText(d.change, (x) => x) : '', d.away.length > 0 ? t('calendar.away') : '', ...lines(d).map((l) => [l.time, l.text].filter(Boolean).join(' '))].filter(Boolean).join('. ');
