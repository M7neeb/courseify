// Short notes from school: what a teacher said, what to bring, what will be in a test. Each belongs
// to a subject and, when it speaks of a test, to that test.

import { byId, dated, isDay, isTime, mergeList } from './listRecords.ts';
import { readPhotos, withPhotos } from './photos.ts';
import { subjectKey } from './subjects.ts';
import type { SubjectNote, Task } from './types.ts';
export type { SubjectNote } from './types.ts';

export type NewSubjectNote = Pick<SubjectNote, 'subject' | 'text' | 'date' | 'test' | 'photos'>;

const tidy = (n: NewSubjectNote): NewSubjectNote => ({ subject: n.subject.trim(), text: n.text.trim(), date: n.date, ...(n.test ? { test: n.test } : {}), ...withPhotos(n.photos) });

export const addNote = (all: readonly SubjectNote[], note: NewSubjectNote, now: Date = new Date()): SubjectNote[] => [...all, { ...tidy(note), ...dated(now) }];

export const editNote = (all: readonly SubjectNote[], id: string, note: NewSubjectNote, now: Date = new Date()): SubjectNote[] =>
  all.map((n) => (n.id === id ? { ...tidy(note), id, createdAt: n.createdAt, changedAt: now.toISOString() } : n));

const MONTHS = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
const ENGLISH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** The days a text speaks of: "10.01.", "10.1.27", "am 10. Januar", "10 January", "2027-01-10". */
export function daysIn(text: string, today: string): string[] {
  const out: string[] = [];
  const add = (d: number, m: number, y?: number) => {
    // Without a year it is the next time that day comes; "last week" still counts as this year's.
    let year = y === undefined ? Number(today.slice(0, 4)) : y < 100 ? 2000 + y : y;
    const day = (at: number) => `${at}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (y === undefined && Date.parse(day(year)) < Date.parse(today) - 60 * 86_400_000) year += 1;
    const value = day(year);
    if (isDay(value) && new Date(`${value}T12:00:00Z`).getUTCDate() === d) out.push(value);
  };
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) add(Number(m[3]), Number(m[2]), Number(m[1]));
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2})(?!\d))?/g)) add(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})(?:\.|st|nd|rd|th)?\s+(?:of\s+)?(\p{L}{3,})\.?(?:\s+(\d{4}))?/giu)) {
    const name = m[2]!.toLocaleLowerCase('de').slice(0, 3);
    const month = Math.max(MONTHS.indexOf(name), ENGLISH.indexOf(name));
    if (month >= 0) add(Number(m[1]), month + 1, m[3] ? Number(m[3]) : undefined);
  }
  return [...new Set(out)];
}

const ABOUT_TEST = /(klausur|klassenarbeit|arbeit\b|kursarbeit|schulaufgabe|prüfung|\btests?\b|\bexams?\b|kommt dran|drankommen|relevant)/i;

/** The test a note means: the one on a day it names, or the next one when it only says "the test". */
export function testFor(note: Pick<SubjectNote, 'subject' | 'text'>, tasks: readonly Task[], today: string): Task | null {
  const key = subjectKey(note.subject);
  const tests = tasks.filter((t) => t.kind === 'test' && key && subjectKey(t.subject) === key).sort((a, b) => a.due.localeCompare(b.due));
  const days = daysIn(note.text, today);
  if (days.length > 0) return tests.find((t) => days.includes(t.due)) ?? null;
  return ABOUT_TEST.test(note.text) ? (tests.find((t) => t.due >= today && !t.done) ?? null) : null;
}

/** Newest first. */
export const byDate = (notes: readonly SubjectNote[]): SubjectNote[] => [...notes].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

export function readSubjectNotes(raw: unknown): SubjectNote[] {
  const out = new Map<string, SubjectNote>();
  for (const n of Array.isArray(raw) ? (raw as (Partial<SubjectNote> | null)[]) : []) {
    if (!n || typeof n.id !== 'string' || typeof n.subject !== 'string' || typeof n.text !== 'string') continue;
    if (!n.text.trim() && readPhotos(n.photos).length === 0) continue;
    if (!isDay(n.date) || !isTime(n.createdAt) || !isTime(n.changedAt)) continue;
    out.set(n.id, { id: n.id, subject: n.subject, text: n.text, date: n.date, ...(typeof n.test === 'string' && n.test ? { test: n.test } : {}), ...withPhotos(n.photos), createdAt: n.createdAt, changedAt: n.changedAt });
  }
  return byId([...out.values()]);
}

export const mergeSubjectNotes = (mine: readonly SubjectNote[], theirs: readonly SubjectNote[], tombstones: Record<string, string>): SubjectNote[] => mergeList(mine, theirs, tombstones, 'snote');
