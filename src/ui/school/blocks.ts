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
  /** What a longer stretch of learning is made of. */
  parts?: { key: string; short: string; title: string; color: string }[];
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

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** The longest break inside one stretch of learning. */
const BREAK = 15;

/** Homework and learning that follow each other become one block: five minutes on their own are too thin to read. */
export function joinWork(blocks: readonly Block[], title: string): Block[] {
  const out: Block[] = [];
  let last: Block | undefined;
  for (const b of [...blocks].sort((a, c) => a.start.localeCompare(c.start))) {
    const part = { key: b.key, short: b.short, title: b.title, color: b.color };
    if (b.kind === 'work' && last && minutes(b.start) - minutes(last.end) <= BREAK) {
      if (!last.parts) Object.assign(last, { parts: [{ key: last.key, short: last.short, title: last.title, color: last.color }], title, short: '', sub: '', color: '' });
      // Homework and a test in one subject share a label.
      if (!last.parts!.some((x) => x.short === b.short)) last.parts!.push(part);
      last.end = b.end;
      continue;
    }
    const own = { ...b };
    out.push(own);
    last = b.kind === 'work' ? own : undefined;
  }
  return out;
}
