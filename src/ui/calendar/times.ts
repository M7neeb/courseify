// The timed plan of a day, ready to show.

import { dayTimes, type PlanEntry, type Work } from '../../core/dayPlan.ts';
import type { Task } from '../../core/homework.ts';
import { homeworkMinutes, neededAt } from '../../core/homeworkPlan.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { timeOf } from '../../core/school/text.ts';
import { app } from '../../core/state.svelte.ts';
import type { StudyOn } from '../homework/plan.ts';
import type { DayInfo } from './day.ts';

export interface TimedDay {
  entries: PlanEntry[];
  /** Minutes that don't fit into the day. */
  left: number;
  /** Homework that is needed at school today, with the time its lesson begins. The evening would be too late. */
  before: { task: Task; at: string }[];
  work: Map<string, { task: Task } | { study: StudyOn; minutes: number }>;
}

export function timedDay(info: DayInfo, today: string, now: number): TimedDay {
  const work: Work[] = [];
  const by: TimedDay['work'] = new Map();
  if (info.day < today) return { entries: [], left: 0, before: [], work: by };
  const before: TimedDay['before'] = [];
  for (const task of homework.tasks.filter((x) => info.toDo.includes(x.id))) {
    const at = info.day === today ? neededAt(task, info.school, today, timeOf(new Date(now))) : null;
    if (at) {
      before.push({ task, at });
      continue;
    }
    work.push({ key: `h:${task.id}`, minutes: homeworkMinutes(task) });
    by.set(`h:${task.id}`, { task });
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
  return { entries, left: left.reduce((n, w) => n + w.minutes, 0), before: before.sort((a, b) => a.at.localeCompare(b.at)), work: by };
}

/** What has a time on that day; an entry over several days has none that counts. */
export const timedEvents = (info: DayInfo) => info.events.filter((x) => x.event.start && x.first === x.last);
