// What is different since the school's app was last asked: new homework, a moved test, a cancelled
// lesson, a mark, new material. The school's own apps mostly don't say.

import { dayAfter } from '../homework.ts';
import type { SchoolData, SchoolLesson, SchoolTask } from './types.ts';

export type ChangeKind = 'homework' | 'test' | 'moved' | 'cancelled' | 'changed' | 'mark' | 'material' | 'date';

export interface SchoolChange {
  /** The same change keeps its id, so it is told once. */
  id: string;
  kind: ChangeKind;
  /** When it was noticed. */
  at: string;
  /** The subject or the course room. */
  subject: string;
  text: string;
  /** The day it is about. */
  day?: string;
  /** The day before it was moved. */
  from?: string;
  time?: string;
  link?: string;
  /** How many, when several came at once. */
  n?: number;
}

const KEEP_DAYS = 30;
const KEEP = 80;
/** More than this at once is a list that failed to load last time, not news. */
const FLOOD = 15;

const lessonKey = (l: SchoolLesson) => `${l.day} ${l.start} ${l.subject}`;

/** `before` is what the same app said last time; without it everything would be new. */
export function whatChanged(before: SchoolData | undefined, after: SchoolData, today: string, now: Date): SchoolChange[] {
  if (!before) return [];
  const at = now.toISOString();
  const out: SchoolChange[] = [];

  const known = new Map(before.tasks.map((x) => [x.id, x]));
  const added = after.tasks.filter((x) => !known.has(x.id) && x.due >= today && !x.done);
  const link = (x: SchoolTask) => (x.link ? { link: x.link } : {});
  if (added.length <= FLOOD || before.tasks.length > 0) for (const x of added.slice(0, FLOOD)) out.push({ id: `new ${x.id}`, kind: x.kind, at, subject: x.subject, text: x.text, day: x.due, ...link(x) });
  for (const x of after.tasks) {
    const old = known.get(x.id);
    if (!old) continue;
    if (old.due !== x.due && (x.due >= today || old.due >= today)) out.push({ id: `moved ${x.id} ${x.due}`, kind: 'moved', at, subject: x.subject, text: x.text, day: x.due, from: old.due, ...link(x) });
    if (x.mark && x.mark !== old.mark) out.push({ id: `mark ${x.id} ${x.mark}`, kind: 'mark', at, subject: x.subject, text: [x.text, x.mark].filter(Boolean).join(': '), ...link(x) });
  }

  // Only days the last look knew about too: a week that comes into reach is not news.
  const reach = before.lessons.reduce((m, l) => (l.day > m ? l.day : m), '');
  const was = new Set(before.lessons.map((l) => `${lessonKey(l)} ${l.state ?? ''}`));
  const usual = new Set(before.lessons.map((l) => `${l.day} ${l.subject}`));
  for (const l of after.lessons) {
    if (!l.state || l.day < today || l.day > reach || was.has(`${lessonKey(l)} ${l.state}`)) continue;
    // An extra lesson in a subject the day didn't have is news as well, but not a cancelled one nobody had.
    if (l.state === 'cancelled' && !usual.has(`${l.day} ${l.subject}`)) continue;
    out.push({ id: `${l.state} ${lessonKey(l)}`, kind: l.state, at, subject: l.subject, text: l.state === 'changed' ? [l.room, l.teacher ?? '', l.note ?? ''].filter(Boolean).join(', ') : (l.note ?? ''), day: l.day, time: l.start });
  }

  const rooms = new Map((before.courses ?? []).map((c) => [c.id, c]));
  for (const c of after.courses ?? []) {
    const old = rooms.get(c.id);
    // An empty room is mostly one that didn't answer.
    if (!old || old.items.length === 0) continue;
    const had = new Map(old.items.map((x) => [x.link, x]));
    const fresh = c.items.filter((x) => !had.has(x.link));
    if (fresh.length > 0) out.push({ id: `material ${c.id} ${fresh.map((x) => x.link).join(' ').slice(0, 200)}`, kind: 'material', at, subject: c.name, text: fresh.slice(0, 3).map((x) => x.name).join(', '), n: fresh.length, link: fresh.length === 1 ? fresh[0]!.link : c.link });
    for (const x of c.items) {
      const one = had.get(x.link);
      if (one && x.mark && x.mark !== one.mark) out.push({ id: `mark ${x.link} ${x.mark}`, kind: 'mark', at, subject: c.name, text: `${x.name}: ${x.mark}`, link: x.link });
    }
  }

  const dates = new Set(before.events.map((e) => e.id));
  const events = after.events.filter((e) => !dates.has(e.id) && (e.end ?? e.day) >= today);
  if (before.events.length > 0 && events.length <= FLOOD) for (const e of events) out.push({ id: `date ${e.id}`, kind: 'date', at, subject: '', text: e.title, day: e.day, ...(e.start ? { time: e.start } : {}) });
  return out;
}

/** Puts the new ones on top; each is kept for a month. */
export function keepChanges(old: readonly SchoolChange[], fresh: readonly SchoolChange[], now: Date): SchoolChange[] {
  const since = `${dayAfter(now.toISOString().slice(0, 10), -KEEP_DAYS)}T00:00:00.000Z`;
  const ids = new Set(fresh.map((x) => x.id));
  return [...fresh, ...old.filter((x) => !ids.has(x.id) && x.at >= since)].slice(0, KEEP);
}

const KINDS: readonly ChangeKind[] = ['homework', 'test', 'moved', 'cancelled', 'changed', 'mark', 'material', 'date'];

/** What was read back from this device. */
export const readChanges = (raw: unknown): SchoolChange[] =>
  Array.isArray(raw) ? (raw as (Partial<SchoolChange> | null)[]).filter((x): x is SchoolChange => !!x && KINDS.includes(x.kind as ChangeKind) && [x.id, x.at, x.subject, x.text].every((v) => typeof v === 'string')) : [];
