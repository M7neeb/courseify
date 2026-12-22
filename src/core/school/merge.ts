// Puts homework and tests from the school app into the learner's own list. There they can be ticked
// off, planned with a course and shown everywhere, and what the learner changed stays theirs.

import { parseMark } from '../grades.ts';
import { subjectKey } from '../subjects.ts';
import type { Mark, Task } from '../types.ts';
import type { SchoolApp, SchoolData, SchoolLesson, SchoolTask } from './types.ts';

const same = (a: SchoolTask | undefined, b: SchoolTask) => a?.subject === b.subject && a.text === b.text && a.due === b.due;

export function takeTasks(tasks: readonly Task[], incoming: readonly SchoolTask[], before: readonly SchoolTask[], app: SchoolApp, deleted: Record<string, string>, today: string, now: Date): Task[] {
  const at = now.toISOString();
  const last = new Map(before.map((x) => [x.id, x]));
  const out = new Map(tasks.map((t) => [t.id, t]));
  for (const x of new Map(incoming.map((i) => [i.id, i])).values()) {
    const mine = out.get(x.id);
    if (!mine) {
      // Old things are not worth a new entry, and what the learner deleted stays away.
      if (x.due < today || deleted[`task:${x.id}`]) continue;
      out.set(x.id, { id: x.id, subject: x.subject, text: x.text, kind: x.kind, due: x.due, from: app, ...(x.done ? { done: at } : {}), createdAt: at, changedAt: at });
      continue;
    }
    // Only what the school changed since last time is taken over.
    const old = last.get(x.id);
    const moved = old !== undefined && !same(old, x);
    const ticked = !!x.done && !mine.done && !old?.done;
    if (!moved && !ticked) continue;
    out.set(x.id, {
      ...mine,
      ...(moved && x.due !== old.due ? { due: x.due } : {}),
      ...(moved && x.text !== old.text && x.text ? { text: x.text } : {}),
      ...(moved && x.subject !== old.subject && x.subject ? { subject: x.subject } : {}),
      ...(ticked ? { done: at } : {}),
      changedAt: at
    });
  }
  return [...out.values()];
}

/** Marks the school has entered itself, each once. One that was deleted, or typed in before, is left alone. */
export function takeMarks(marks: readonly Mark[], incoming: readonly SchoolTask[], deleted: Record<string, string>, now: Date): Mark[] {
  const at = now.toISOString();
  const known = new Set(marks.flatMap((m) => [m.id, ...(m.test ? [m.test] : [])]));
  const typed = new Set(marks.map((m) => `${subjectKey(m.subject)} ${m.date}`));
  const added = incoming.flatMap((x): Mark[] => {
    const id = `${x.id}-mark`;
    const subject = x.subject || x.text;
    const value = x.mark ? parseMark(x.mark, 'marks') : null;
    // A plain number above 6 can only be points.
    const points = x.mark && value === null ? parseMark(x.mark, 'points') : null;
    if (x.kind !== 'test' || (value ?? points) === null || known.has(id) || known.has(x.id) || deleted[`mark:${id}`] || typed.has(`${subjectKey(subject)} ${x.due}`)) return [];
    return [{ id, subject, name: x.subject ? x.text : '', value: (value ?? points)!, scale: value === null ? 'points' : 'marks', weight: 1, date: x.due, test: x.id, createdAt: at, changedAt: at }];
  });
  return added.length > 0 ? [...marks, ...added] : [...marks];
}

/** What was read back from this device, or null when it is damaged. */
export function readData(raw: unknown): SchoolData | null {
  const d = raw as Partial<SchoolData> | null | undefined;
  if (!d || !Array.isArray(d.lessons) || !Array.isArray(d.tasks) || !Array.isArray(d.events)) return null;
  const texts = (x: unknown, ...keys: string[]) => !!x && typeof x === 'object' && keys.every((k) => typeof (x as Record<string, unknown>)[k] === 'string');
  return { lessons: d.lessons.filter((l) => texts(l, 'day', 'start', 'end', 'subject', 'room')), tasks: d.tasks.filter((x) => texts(x, 'id', 'subject', 'text', 'due', 'kind')), events: d.events.filter((e) => texts(e, 'id', 'title', 'day')) };
}

/** The lessons of a day, or null when the school's timetable doesn't reach that far. */
export function lessonsAt(all: readonly SchoolLesson[], day: string): SchoolLesson[] | null {
  if (all.length === 0) return null;
  const days = all.map((l) => l.day).sort();
  // The last week counts as whole, so a free Friday is free and not unknown.
  const end = new Date(`${days.at(-1)}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + ((7 - end.getUTCDay()) % 7));
  if (day < days[0]! || day > end.toISOString().slice(0, 10)) return null;
  return all.filter((l) => l.day === day).sort((a, b) => a.start.localeCompare(b.start));
}
