// What takes up time on a day, ready to be drawn: lessons, dates, homework and learning.

import type { DayInfo } from '../calendar/day.ts';
import { plannedName } from '../calendar/day.ts';
import { timedDay, timedEvents } from '../calendar/times.ts';
import { shortSubject, subjectColor } from '../subjects/color.svelte.ts';

export interface Block {
  key: string;
  kind: 'lesson' | 'event' | 'work';
  state?: 'cancelled' | 'changed';
  start: string;
  end: string;
  title: string;
  short: string;
  /** Room, teacher or note. */
  sub: string;
  color: string;
}

const hourLater = (time: string): string => (time < '23:00' ? `${String(Number(time.slice(0, 2)) + 1).padStart(2, '0')}${time.slice(2)}` : '23:59');

export function blocksOf(info: DayInfo, today: string, now: number): Block[] {
  const plan = timedDay(info, today, now);
  return [
    ...info.school.map((l, i): Block => ({ key: `l${i}`, kind: 'lesson', ...(l.state ? { state: l.state } : {}), start: l.start, end: l.end, title: l.subject, short: shortSubject(l.subject, l.short), sub: [l.room, l.teacher ?? ''].filter(Boolean).join(', '), color: subjectColor(l.subject) })),
    ...timedEvents(info).map(({ event }): Block => ({ key: `e${event.id}`, kind: 'event', start: event.start!, end: event.endTime && event.endTime > event.start! ? event.endTime : hourLater(event.start!), title: event.title, short: event.title, sub: event.note ?? '', color: '' })),
    ...plan.entries.flatMap((e): Block[] => {
      const work = e.kind === 'work' ? plan.work.get(e.key) : undefined;
      if (e.kind !== 'work' || !work) return [];
      const [title, subject] = 'task' in work ? [work.task.text || work.task.subject, work.task.subject] : [plannedName(work.study.planned), work.study.planned.task?.subject ?? work.study.planned.course?.subject ?? ''];
      return [{ key: `w${e.key}${e.from}`, kind: 'work', start: e.from, end: e.to, title, short: shortSubject(subject || title), sub: '', color: subjectColor(subject || title) }];
    })
  ];
}
