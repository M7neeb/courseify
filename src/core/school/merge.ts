// Puts homework and tests from the school app into the learner's own list. There they can be ticked
// off, planned with a course and shown everywhere, and what the learner changed stays theirs.

import { parseMark } from '../grades.ts';
import { readChanges } from './news.ts';
import { subjectIn, subjectKey, type SubjectInfo } from '../subjects.ts';
import type { Mark, Task } from '../types.ts';
import type { CourseItem, SchoolAbsence, SchoolApp, SchoolCourse, SchoolData, SchoolLesson, SchoolNews, SchoolPart, SchoolTask } from './types.ts';

const same = (a: SchoolTask | undefined, b: SchoolTask) => a?.subject === b.subject && a.text === b.text && a.due === b.due && a.detail === b.detail && a.link === b.link;

/** Untis tells of tests in the timetable and in its list of exams. */
const marked = (id: string): boolean => id.startsWith('untis-t');

/** The same test told twice, by two of the school's apps or in two places of one: one day, one subject. */
function told(tasks: Iterable<Task>, x: SchoolTask, subject: string, app: SchoolApp): boolean {
  if (x.kind !== 'test') return false;
  for (const t of tasks) if (t.kind === 'test' && t.due === x.due && (t.from !== app || marked(t.id) !== marked(x.id)) && subject && subjectKey(t.subject) === subjectKey(subject)) return true;
  return false;
}

export function takeTasks(tasks: readonly Task[], incoming: readonly SchoolTask[], before: readonly SchoolTask[], app: SchoolApp, deleted: Record<string, string>, today: string, now: Date, subjects: readonly SubjectInfo[] = []): Task[] {
  const at = now.toISOString();
  const last = new Map(before.map((x) => [x.id, x]));
  const out = new Map(tasks.map((t) => [t.id, t]));
  for (const x of new Map(incoming.map((i) => [i.id, i])).values()) {
    const mine = out.get(x.id);
    if (!mine) {
      // Old things are not worth a new entry, and what the learner deleted stays away.
      if (x.due < today || deleted[`task:${x.id}`]) continue;
      // Moodle names the course room and IServ nothing at all; the subject is often in there.
      const subject = subjectIn(x.subject, subjects) || subjectIn(x.text, subjects) || x.subject;
      if (told(out.values(), x, subject, app)) continue;
      out.set(x.id, { id: x.id, subject, text: x.text, kind: x.kind, due: x.due, from: app, ...(x.detail ? { detail: x.detail } : {}), ...(x.link ? { link: x.link } : {}), ...(x.done ? { done: at } : {}), createdAt: at, changedAt: at });
      continue;
    }
    // Only what the school changed since last time is taken over.
    const old = last.get(x.id);
    const moved = old !== undefined && !same(old, x);
    const more = (!mine.detail && !!x.detail) || (!mine.link && !!x.link);
    const ticked = !!x.done && !mine.done && !old?.done;
    if (!moved && !ticked && !more) continue;
    out.set(x.id, {
      ...mine,
      ...(moved && x.due !== old.due ? { due: x.due } : {}),
      ...(moved && x.text !== old.text && x.text ? { text: x.text } : {}),
      ...(moved && x.subject !== old.subject && x.subject ? { subject: x.subject } : {}),
      ...(x.detail ? { detail: x.detail } : {}),
      ...(x.link ? { link: x.link } : {}),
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

const texts = (x: unknown, ...keys: string[]): boolean => !!x && typeof x === 'object' && keys.every((k) => typeof (x as Record<string, unknown>)[k] === 'string');
const those = <T>(v: unknown, ...keys: string[]): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => texts(x, ...keys)) : []);

/** What was read back from this device, or null when it is damaged. */
export function readData(raw: unknown): SchoolData | null {
  const d = raw as Partial<SchoolData> | null | undefined;
  if (!d || !Array.isArray(d.lessons) || !Array.isArray(d.tasks) || !Array.isArray(d.events)) return null;
  const courses = those<SchoolCourse>(d.courses, 'id', 'name', 'link').map((c) => ({ ...c, items: those<CourseItem>(c.items, 'name', 'kind', 'link') }));
  return {
    lessons: those(d.lessons, 'day', 'start', 'end', 'subject', 'room'),
    tasks: those(d.tasks, 'id', 'subject', 'text', 'due', 'kind'),
    events: those(d.events, 'id', 'title', 'day'),
    ...(courses.length > 0 ? { courses } : {})
  };
}

/** What only the device that fetched it keeps: letters, absences, and how the last look went. */
export type PrivateData = Pick<SchoolData, 'news' | 'absences' | 'parts' | 'changes'>;

export function readPrivate(raw: unknown): PrivateData {
  const d = raw as PrivateData | null | undefined;
  return { news: those<SchoolNews>(d?.news, 'id', 'kind', 'title', 'text', 'day'), absences: those<SchoolAbsence>(d?.absences, 'id', 'day', 'start', 'endTime', 'reason'), parts: those<SchoolPart>(d?.parts, 'part', 'state'), changes: readChanges(d?.changes) };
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
