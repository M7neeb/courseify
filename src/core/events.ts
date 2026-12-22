// What the learner puts into the calendar: one day or several, once or again and again.

import { daysBetween } from './goals.ts';
import { escapeText, icsStamp } from './habit.ts';
import { dayAfter } from './homework.ts';
import { byId, dated, isDay, isTime, mergeList } from './listRecords.ts';
import type { CalendarEvent, EventRepeat } from './types.ts';
export type { CalendarEvent, EventRepeat } from './types.ts';

export type NewEvent = Omit<CalendarEvent, 'id' | 'createdAt' | 'changedAt' | 'skip'>;

export const REPEATS: readonly EventRepeat[] = ['week', '2weeks', 'month', 'year'];
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** The longest an entry can go on without a break. */
const MAX_LENGTH = 366;

function tidy(e: NewEvent): NewEvent {
  const timed = !!e.start && CLOCK.test(e.start);
  const until = e.repeat && e.until && e.until >= e.date ? e.until : '';
  return {
    title: e.title.trim(),
    date: e.date,
    ...(e.end && e.end > e.date ? { end: e.end } : {}),
    ...(timed ? { start: e.start } : {}),
    ...(timed && e.endTime && CLOCK.test(e.endTime) && (e.endTime > e.start! || (e.end && e.end > e.date)) ? { endTime: e.endTime } : {}),
    ...(e.note?.trim() ? { note: e.note.trim() } : {}),
    ...(e.repeat ? { repeat: e.repeat } : {}),
    ...(until ? { until } : {}),
    ...(e.free ? { free: true } : {})
  };
}

export const addEvent = (all: readonly CalendarEvent[], event: NewEvent, now: Date = new Date()): CalendarEvent[] => [...all, { ...tidy(event), ...dated(now) }];

export function editEvent(all: readonly CalendarEvent[], id: string, event: NewEvent, now: Date = new Date()): CalendarEvent[] {
  return all.map((e) => {
    if (e.id !== id) return e;
    const next = tidy(event);
    // Days left out only mean something while it repeats on the same days.
    const keep = e.skip && next.repeat && next.repeat === e.repeat && next.date === e.date;
    return { ...next, ...(keep ? { skip: e.skip } : {}), id, createdAt: e.createdAt, changedAt: now.toISOString() };
  });
}

/** Leaves out one time of an entry that repeats; `first` is the day that time starts on. */
export const skipDay = (all: readonly CalendarEvent[], id: string, first: string, now: Date = new Date()): CalendarEvent[] =>
  all.map((e) => (e.id === id ? { ...e, skip: [...new Set([...(e.skip ?? []), first])].sort(), changedAt: now.toISOString() } : e));

export const unskipDay = (all: readonly CalendarEvent[], id: string, first: string, now: Date = new Date()): CalendarEvent[] =>
  all.map((e) => {
    if (e.id !== id) return e;
    const { skip = [], ...rest } = e;
    const left = skip.filter((d) => d !== first);
    return { ...rest, ...(left.length > 0 ? { skip: left } : {}), changedAt: now.toISOString() };
  });

const lastOfMonth = (year: number, month: number) => new Date(year, month, 0, 12).getDate();

/** True when the entry begins on this day. The 31st comes on the last day of a shorter month. */
function beginsOn(e: CalendarEvent, day: string): boolean {
  if (day === e.date) return !e.skip?.includes(day);
  if (!e.repeat || day < e.date || (e.until && day > e.until) || e.skip?.includes(day)) return false;
  if (e.repeat === 'week' || e.repeat === '2weeks') return daysBetween(e.date, day) % (e.repeat === 'week' ? 7 : 14) === 0;
  const [, month, date] = e.date.split('-').map(Number) as [number, number, number];
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return (e.repeat === 'month' || m === month) && d === Math.min(date, lastOfMonth(y, m));
}

export interface EventOn {
  event: CalendarEvent;
  /** The day this time of it starts and ends. */
  first: string;
  last: string;
}

/** The entries on a day: whole days first, then by time. */
export function eventsOn(all: readonly CalendarEvent[], day: string): EventOn[] {
  const out: EventOn[] = [];
  for (const event of all) {
    if (day < event.date) continue;
    const length = event.end ? Math.min(MAX_LENGTH, daysBetween(event.date, event.end)) : 0;
    if (!event.repeat) {
      if (day <= dayAfter(event.date, length)) out.push({ event, first: event.date, last: dayAfter(event.date, length) });
      continue;
    }
    for (let back = 0; back <= length; back++) {
      const first = dayAfter(day, -back);
      if (!beginsOn(event, first)) continue;
      out.push({ event, first, last: dayAfter(first, length) });
      break;
    }
  }
  const time = (x: EventOn) => (x.first === day ? (x.event.start ?? '') : '');
  return out.sort((a, b) => time(a).localeCompare(time(b)) || a.event.createdAt.localeCompare(b.event.createdAt));
}

/** The days without studying, from `from` for `days` days. */
export function freeDays(all: readonly CalendarEvent[], from: string, days: number): Set<string> {
  const free = all.filter((e) => e.free);
  const out = new Set<string>();
  if (free.length > 0) for (let i = 0, day = from; i < days; i++, day = dayAfter(day)) if (eventsOn(free, day).length > 0) out.add(day);
  return out;
}

// ---------- calendar file ----------

const flat = (day: string) => day.replace(/-/g, '');

function rule(e: CalendarEvent): string[] {
  if (!e.repeat) return [];
  const [, month, date] = e.date.split('-').map(Number) as [number, number, number];
  // Calendars leave short months out, so the last days of a month need their own rule.
  const late = date > 28 ? `;BYMONTHDAY=${Array.from({ length: date - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : '';
  const parts = { week: 'FREQ=WEEKLY', '2weeks': 'FREQ=WEEKLY;INTERVAL=2', month: `FREQ=MONTHLY${late}`, year: `FREQ=YEARLY${month === 2 && date === 29 ? `;BYMONTH=2${late}` : ''}` };
  const until = e.until ? `;UNTIL=${flat(e.until)}${e.start ? 'T235959' : ''}` : '';
  const skipped = (e.skip ?? []).map((d) => (e.start ? `EXDATE:${flat(d)}T${e.start.replace(':', '')}00` : `EXDATE;VALUE=DATE:${flat(d)}`));
  return [`RRULE:${parts[e.repeat]}${until}`, ...skipped];
}

/** The lines of every entry that is not over yet, for a calendar file. */
export function eventLines(all: readonly CalendarEvent[], today: string, now: Date = new Date()): string[] {
  return all
    .filter((e) => (e.repeat ? !e.until || e.until >= today : (e.end ?? e.date) >= today))
    .flatMap((e) => {
      const last = e.end ?? e.date;
      const clock = (day: string, time: string) => `${flat(day)}T${time.replace(':', '')}00`;
      return [
        'BEGIN:VEVENT',
        `UID:event-${e.id}@courseify`,
        `SEQUENCE:${Math.max(0, Math.round((Date.parse(e.changedAt) - Date.parse(e.createdAt)) / 1000))}`,
        `DTSTAMP:${icsStamp(now)}`,
        ...(e.start
          ? [`DTSTART:${clock(e.date, e.start)}`, ...(e.endTime || last > e.date ? [`DTEND:${clock(last, e.endTime ?? '23:59')}`] : [])]
          : [`DTSTART;VALUE=DATE:${flat(e.date)}`, `DTEND;VALUE=DATE:${flat(dayAfter(last))}`]),
        ...rule(e),
        `SUMMARY:${escapeText(e.title)}`,
        ...(e.note ? [`DESCRIPTION:${escapeText(e.note)}`] : []),
        ...(e.start ? [] : ['TRANSP:TRANSPARENT']),
        // Half an hour before, or at 17:00 the day before a whole day.
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(e.title)}`,
        `TRIGGER:-${e.start ? 'PT30M' : 'PT7H'}`,
        'END:VALARM',
        'END:VEVENT'
      ];
    });
}

/** Learning at a set time, with a reminder when it starts. The same day and test keep their id, so adding the file again moves them. */
export function studyLines(blocks: readonly { id: string; day: string; from: string; to: string; title: string }[], now: Date = new Date()): string[] {
  return blocks.flatMap((b) => [
    'BEGIN:VEVENT',
    `UID:study-${b.day}-${b.id.replace(/[^\w-]/g, '')}@courseify`,
    `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
    `DTSTAMP:${icsStamp(now)}`,
    `DTSTART:${flat(b.day)}T${b.from.replace(':', '')}00`,
    `DTEND:${flat(b.day)}T${b.to.replace(':', '')}00`,
    `SUMMARY:${escapeText(b.title)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(b.title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT'
  ]);
}

// ---------- reading and merging ----------

export function readEvents(raw: unknown): CalendarEvent[] {
  const out = new Map<string, CalendarEvent>();
  for (const item of Array.isArray(raw) ? (raw as (Partial<CalendarEvent> | null)[]) : []) {
    if (!item || typeof item.id !== 'string' || typeof item.title !== 'string' || !item.title.trim() || !isDay(item.date)) continue;
    if (!isTime(item.createdAt) || !isTime(item.changedAt)) continue;
    const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
    const day = (v: unknown) => (isDay(v) ? v : undefined);
    const repeat = REPEATS.find((r) => r === item.repeat);
    const skip = repeat && Array.isArray(item.skip) ? [...new Set(item.skip.filter(isDay))].sort() : [];
    const event = tidy({ title: item.title, date: item.date, end: day(item.end), start: text(item.start), endTime: text(item.endTime), note: text(item.note), repeat, until: day(item.until), free: item.free === true });
    out.set(item.id, { ...event, ...(skip.length > 0 ? { skip } : {}), id: item.id, createdAt: item.createdAt, changedAt: item.changedAt });
  }
  return byId([...out.values()]);
}

export const mergeEvents = (mine: readonly CalendarEvent[], theirs: readonly CalendarEvent[], tombstones: Record<string, string>): CalendarEvent[] => mergeList(mine, theirs, tombstones, 'event');
