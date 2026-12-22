// The timed plan of a day, ready to show.

import { dayTimes, type PlanEntry, type Work } from '../../core/dayPlan.ts';
import { dayAfter, type Task } from '../../core/homework.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { timeOf } from '../../core/school/text.ts';
import { app } from '../../core/state.svelte.ts';
import type { StudyOn } from '../homework/plan.ts';
import type { DayInfo } from './day.ts';

/** Homework is planned the day before; how long it takes is a guess. */
const HOMEWORK_MINUTES = 20;

export interface TimedDay {
  entries: PlanEntry[];
  /** Minutes that don't fit into the day. */
  left: number;
  work: Map<string, { task: Task } | { study: StudyOn; minutes: number }>;
}

export function timedDay(info: DayInfo, today: string, now: number): TimedDay {
  const work: Work[] = [];
  const by: TimedDay['work'] = new Map();
  if (info.day < today) return { entries: [], left: 0, work: by };
  if (!info.free) {
    const due = dayAfter(info.day);
    for (const task of homework.tasks.filter((x) => x.kind === 'homework' && !x.done && x.due === due)) {
      work.push({ key: `h:${task.id}`, minutes: HOMEWORK_MINUTES });
      by.set(`h:${task.id}`, { task });
    }
  }
  for (const study of info.study) {
    const minutes = study.steps.reduce((n, s) => n + (s.done ? 0 : s.minutes), 0);
    if (minutes === 0) continue;
    work.push({ key: `s:${study.planned.key}`, minutes });
    by.set(`s:${study.planned.key}`, { study, minutes });
  }
  const { entries, left } = dayTimes({
    lessons: info.school.filter((l) => l.state !== 'cancelled'),
    fixed: timedEvents(info).map(({ event }) => ({ start: event.start!, end: event.endTime })),
    work,
    prefs: app.settings.dayTimes,
    ...(info.day === today ? { now: timeOf(new Date(now)) } : {})
  });
  return { entries, left: left.reduce((n, w) => n + w.minutes, 0), work: by };
}

/** What has a time on that day; an entry over several days has none that counts. */
export const timedEvents = (info: DayInfo) => info.events.filter((x) => x.event.start && x.first === x.last);
