// "What was it about today?": which of the day's lessons nothing is written down for yet, and what they were
// probably about. What is written here is what the list for the next test is made of.

import { lessonTopic, sameTopic, sectionTopic, topicOf } from './examScope.ts';
import type { SchoolCourse, SchoolLesson } from './school/types.ts';
import { subjectIn, subjectKey } from './subjects.ts';
import type { SubjectNote, Task } from './types.ts';

/** A lesson the learner had nothing to say about. */
export interface Passed {
  key: string;
  day: string;
}

/** After this many in a row a subject is left alone, until something is written about it again. */
export const ENOUGH = 3;
const KEEP = 60;

/** Subjects nobody is asked about any more. */
export function quiet(key: string, passed: readonly Passed[], notes: readonly Pick<SubjectNote, 'subject' | 'date'>[]): boolean {
  const last = notes.filter((n) => subjectKey(n.subject) === key).reduce((day, n) => (n.date > day ? n.date : day), '');
  return passed.filter((p) => p.key === key && p.day > last).length >= ENOUGH;
}

/** The subjects of a day to ask about, in the order they were taught. None before the last lesson is over. */
export function toAsk({ day, time, lessons, notes, passed }: { day: string; time: string; lessons: readonly SchoolLesson[]; notes: readonly SubjectNote[]; passed: readonly Passed[] }): SchoolLesson[] {
  const held = lessons.filter((l) => l.state !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start));
  if (held.length === 0 || held.some((l) => l.end > time)) return [];
  const out = new Map<string, SchoolLesson>();
  for (const l of held) {
    const key = subjectKey(l.subject);
    if (!key || out.has(key) || notes.some((n) => n.date === day && subjectKey(n.subject) === key)) continue;
    if (passed.some((p) => p.key === key && p.day === day) || quiet(key, passed, notes)) continue;
    // A note the school wrote about any of the subject's lessons that day counts.
    out.set(key, held.find((x) => subjectKey(x.subject) === key && x.note) ?? l);
  }
  return [...out.values()];
}

export const pass = (passed: readonly Passed[], keys: readonly string[], day: string): Passed[] => [...passed.filter((p) => !(p.day === day && keys.includes(p.key))), ...keys.map((key) => ({ key, day }))].slice(-KEEP);

export const readPassed = (raw: unknown): Passed[] =>
  (Array.isArray(raw) ? (raw as (Partial<Passed> | null)[]) : []).flatMap((p) => (p && typeof p.key === 'string' && p.key && typeof p.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.day) ? [{ key: p.key, day: p.day }] : [])).slice(-KEEP);

/** What the lesson was probably about, the likeliest first: what the school wrote, new homework, what came last and what comes after it in the course room. */
export function guesses({ lesson, day, notes, tasks, rooms }: { lesson: SchoolLesson; day: string; notes: readonly SubjectNote[]; tasks: readonly Task[]; rooms: readonly SchoolCourse[] }, most = 4): string[] {
  const key = subjectKey(lesson.subject);
  const same = (subject: string) => subjectKey(subject) === key;
  const out: string[] = [];
  const add = (name: string | null) => {
    if (name && !out.some((x) => sameTopic(x, name))) out.push(name);
  };
  add(lesson.note ? lessonTopic(lesson.note) : null);
  for (const x of tasks) if (x.kind === 'homework' && same(x.subject) && x.createdAt.slice(0, 10) === day) add(topicOf(x.text));
  const last = notes.filter((n) => same(n.subject) && n.date < day).sort((a, b) => b.date.localeCompare(a.date)).flatMap((n) => lessonTopic(n.text, 5) ?? [])[0];
  const sections = [...new Set(rooms.filter((r) => subjectIn(r.name, [{ key, name: lesson.subject }])).flatMap((r) => r.items.map((x) => sectionTopic(x.section))))].filter((x) => x !== null);
  const at = last ? sections.findIndex((x) => sameTopic(x, last)) : -1;
  add(last ?? null);
  if (at >= 0) add(sections[at + 1] ?? null);
  // Without a trace of where the class is, the end of the room is the best guess.
  else for (const x of sections.slice(-2).reverse()) add(x);
  return out.slice(0, most);
}
