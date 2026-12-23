// What matters about school at this moment: the lesson that is on, the next one, or when it starts again.

import type { SchoolEvent, SchoolLesson } from './school/types.ts';

export interface NextDay {
  day: string;
  lessons: SchoolLesson[];
}

export type SchoolNow =
  | { kind: 'lesson'; lesson: SchoolLesson; left: number; then?: SchoolLesson }
  | { kind: 'next'; lesson: SchoolLesson; wait: number; first: boolean }
  | { kind: 'over'; next: NextDay | null }
  | { kind: 'holiday'; holiday: SchoolEvent; next: NextDay | null }
  | { kind: 'free'; next: NextDay | null };

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** `lessons` are today's, `next` the first day after today with any. Cancelled ones don't count. */
export function schoolNow({ time, lessons, next, holiday }: { time: string; lessons: readonly SchoolLesson[]; next: NextDay | null; holiday?: SchoolEvent }): SchoolNow {
  const on = lessons.filter((l) => l.state !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start));
  if (on.length === 0) return holiday ? { kind: 'holiday', holiday, next } : { kind: 'free', next };
  const now = on.find((l) => l.start <= time && l.end > time);
  if (now) {
    const then = on.find((l) => l.start >= now.end);
    return { kind: 'lesson', lesson: now, left: minutes(now.end) - minutes(time), ...(then ? { then } : {}) };
  }
  const coming = on.find((l) => l.start > time);
  return coming ? { kind: 'next', lesson: coming, wait: minutes(coming.start) - minutes(time), first: coming === on[0] } : { kind: 'over', next };
}

/** How long after a lesson something from it is still worth writing down. */
const FRESH = 45;

/** The lesson that is on, or the one that has just ended: what the teacher said is from there. */
export function justNow(time: string, lessons: readonly SchoolLesson[]): SchoolLesson | undefined {
  const begun = lessons.filter((l) => l.state !== 'cancelled' && l.start <= time).sort((a, b) => a.start.localeCompare(b.start)).at(-1);
  return begun && minutes(time) - minutes(begun.end) < FRESH ? begun : undefined;
}

// ---------- blocks in proportion to their time ----------

export interface Span {
  start: string;
  end: string;
}

export interface Placed<T> {
  item: T;
  /** In percent of the hours shown. */
  from: number;
  size: number;
  /** Side by side when two things are at once. */
  lane: number;
  lanes: number;
}

/** Whole hours around everything, and at least as long as asked. */
export function hoursAround(spans: readonly Span[], least: [number, number] = [8, 14]): [number, number] {
  let [from, to] = least;
  for (const s of spans) {
    from = Math.min(from, Math.floor(minutes(s.start) / 60));
    to = Math.max(to, Math.ceil(minutes(s.end) / 60));
  }
  return [from, to];
}

export const placeIn = (time: string, [from, to]: readonly [number, number]): number => Math.min(100, Math.max(0, ((minutes(time) - from * 60) / ((to - from) * 60)) * 100));

export function place<T extends Span>(items: readonly T[], hours: readonly [number, number]): Placed<T>[] {
  const out: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let end = '';
  const close = () => {
    const lanes = Math.max(0, ...group.map((p) => p.lane + 1));
    for (const p of group) p.lanes = lanes;
    group = [];
  };
  for (const item of [...items].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))) {
    if (item.start >= end) close();
    let lane = 0;
    while (group.some((p) => p.lane === lane && p.item.end > item.start)) lane += 1;
    const from = placeIn(item.start, hours);
    const placed = { item, from, size: placeIn(item.end, hours) - from, lane, lanes: 1 };
    group.push(placed);
    out.push(placed);
    if (item.end > end) end = item.end;
  }
  close();
  return out;
}

// ---------- the next holidays ----------

const day = (d: string): number => new Date(`${d}T12:00:00Z`).getTime() / 86_400_000;
/** Shorter than this is a day off, not holidays. */
const BREAK = 4;

/** The next holidays and the school days until then, today included while it has any. */
export function nextBreak(free: readonly SchoolEvent[], today: string): { holiday: SchoolEvent; days: number } | null {
  const end = (e: SchoolEvent) => e.end ?? e.day;
  if (free.some((e) => e.day <= today && end(e) >= today)) return null;
  const holiday = free.filter((e) => e.day > today && day(end(e)) - day(e.day) + 1 >= BREAK).sort((a, b) => a.day.localeCompare(b.day))[0];
  if (!holiday) return null;
  let days = 0;
  for (let n = day(today); n < day(holiday.day); n++) {
    const date = new Date(n * 86_400_000).toISOString().slice(0, 10);
    const weekday = new Date(n * 86_400_000).getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !free.some((e) => e.day <= date && end(e) >= date)) days += 1;
  }
  return { holiday, days };
}
