// School marks: averages per subject and the mark needed next.

import { byId, dated, isDay, isTime, mergeList, touch } from './listRecords.ts';
import { daysBetween } from './goals.ts';
import { subjectKey, subjectsOf } from './subjects.ts';
import type { Mark, MarkScale, Task } from './types.ts';
export type { Mark, MarkScale } from './types.ts';

export const SCALES: readonly MarkScale[] = ['marks', 'points', 'percent'];
export const WEIGHTS: readonly number[] = [0.5, 1, 2, 3, 4];

/** German school marks run from 1 (best) to 6, sixth-form points from 0 to 15 (best). */
const RANGE: Record<MarkScale, [low: number, high: number]> = { marks: [1, 6], points: [0, 15], percent: [0, 100] };

/** After this long nobody expects a test back any more. */
const WAIT_DAYS = 120;

export type NewMark = Omit<Mark, 'id' | 'createdAt' | 'changedAt'>;

const clean = (n: number) => Math.round(n * 1000) / 1000;
const inRange = (value: number, scale: MarkScale) => value >= RANGE[scale][0] && value <= RANGE[scale][1];

/** Reads "2", "2,5", "2+", "12" or "87 %". Null when the scale has no such mark. */
export function parseMark(input: string, scale: MarkScale): number | null {
  const text = input.trim().replace(',', '.');
  const tendency = scale === 'marks' ? /^([1-6])\s*([+-])$/.exec(text) : null;
  if (tendency) return clean(Math.min(6, Math.max(1, Number(tendency[1]) + (tendency[2] === '+' ? -0.3 : 0.3))));
  const m = /^(\d{1,3}(?:\.\d+)?)\s*%?$/.exec(text);
  return m && inRange(Number(m[1]), scale) ? Number(m[1]) : null;
}

export const addMark = (marks: readonly Mark[], mark: NewMark, now: Date = new Date()): Mark[] => [...marks, { ...mark, subject: mark.subject.trim(), name: mark.name.trim(), ...dated(now) }];

export function editMark(marks: readonly Mark[], id: string, mark: NewMark, now: Date = new Date()): Mark[] {
  return marks.map((m) => {
    if (m.id !== id) return m;
    const { oral: _, ...rest } = m;
    return { ...rest, ...mark, subject: mark.subject.trim(), name: mark.name.trim(), changedAt: now.toISOString() };
  });
}

export function average(marks: readonly Pick<Mark, 'value' | 'weight'>[]): number | null {
  const weight = marks.reduce((sum, m) => sum + m.weight, 0);
  return weight > 0 ? clean(marks.reduce((sum, m) => sum + m.value * m.weight, 0) / weight) : null;
}

export interface Subject {
  key: string;
  subject: string;
  scale: MarkScale;
  /** Newest first. */
  marks: Mark[];
  average: number;
}

/** What a list of marks comes to: written and oral marks each by their weight, then by their share. */
export function standing(marks: readonly Pick<Mark, 'value' | 'weight' | 'oral'>[], written?: number): number | null {
  const parts = [marks.filter((m) => !m.oral), marks.filter((m) => m.oral)].map(average);
  if (written === undefined || parts[0] === null || parts[1] === null) return average(marks);
  return clean((parts[0]! * written + parts[1]! * (100 - written)) / 100);
}

/** The mark for the report: 2.5 is a 3, 9.5 points are 10. */
export const finalMark = (now: number): number => Math.round(now + 1e-9);

export interface TrendPoint {
  mark: Mark;
  /** Where the subject stood with this mark and all before it. */
  now: number;
  /** Where it stood before. */
  before: number | null;
}

/** Every mark in order of its day, with what it did to the average. */
export function trend(marks: readonly Mark[], written?: number): TrendPoint[] {
  const sorted = [...marks].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return sorted.map((mark, i) => ({ mark, now: standing(sorted.slice(0, i + 1), written)!, before: standing(sorted.slice(0, i), written) }));
}

/** Every mark of one scale, with the mean of all subjects at that time. */
export function overallTrend(marks: readonly Mark[], scale: MarkScale, written: Record<string, number> = {}): TrendPoint[] {
  const own = marks.filter((m) => m.scale === scale).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  let before: number | null = null;
  return own.map((mark, i) => {
    const subjects = subjectList(own.slice(0, i + 1), written);
    const now = clean(subjects.reduce((n, s) => n + s.average, 0) / subjects.length);
    const point = { mark, now, before };
    before = now;
    return point;
  });
}

/** Tests that were written and have no mark yet, the oldest first. */
export function awaitingMark(tasks: readonly Task[], marks: readonly Mark[], today: string): Task[] {
  const known = new Set(marks.flatMap((m) => (m.test ? [m.test] : [])));
  const same = new Set(marks.map((m) => `${subjectKey(m.subject)} ${m.date}`));
  return tasks
    .filter((x) => x.kind === 'test' && !x.noMark && x.due < today && daysBetween(x.due, today) <= WAIT_DAYS && !known.has(x.id) && !same.has(`${subjectKey(x.subject)} ${x.due}`))
    .sort((a, b) => a.due.localeCompare(b.due));
}

export function subjectList(marks: readonly Mark[], written: Record<string, number> = {}): Subject[] {
  const groups = new Map<string, Mark[]>();
  for (const m of marks) {
    const key = `${m.scale}:${subjectKey(m.subject)}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.values()]
    .map((list) => ({
      key: subjectKey(list[0]!.subject),
      subject: subjectsOf(list.map((m) => m.subject))[0]!.name,
      scale: list[0]!.scale,
      marks: [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      average: standing(list, written[subjectKey(list[0]!.subject)])!
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject) || SCALES.indexOf(a.scale) - SCALES.indexOf(b.scale));
}

/** The mean of the subject averages, for each scale that has more than one subject. */
export function overallAverages(subjects: readonly Subject[]): { scale: MarkScale; average: number; subjects: number }[] {
  return SCALES.flatMap((scale) => {
    const own = subjects.filter((s) => s.scale === scale);
    return own.length > 1 ? [{ scale, average: average(own.map((s) => ({ value: s.average, weight: 1 })))!, subjects: own.length }] : [];
  });
}

/** The worst mark that still brings the average to the target, or whether any mark or none will. */
export function neededMark(marks: readonly Mark[], weight: number, target: number): number | 'any' | 'impossible' {
  const scale = marks[0]?.scale ?? 'marks';
  const [low, high] = RANGE[scale];
  const sum = marks.reduce((n, m) => n + m.value * m.weight, 0);
  const total = marks.reduce((n, m) => n + m.weight, 0) + weight;
  const exact = (target * total - sum) / weight;
  if (scale === 'marks') {
    if (exact >= high) return 'any';
    const need = Math.floor(exact * 10 + 1e-6) / 10;
    return need < low ? 'impossible' : need;
  }
  if (exact <= low) return 'any';
  const need = Math.ceil(exact - 1e-6);
  return need > high ? 'impossible' : need;
}

/** The average for the next better grade on the report: 2.4 still rounds to a 2, 9.5 to 10 points. */
export function defaultTarget(now: number, scale: MarkScale): number {
  if (scale === 'marks') return Math.max(1, Math.round(now) - 1) + 0.4;
  if (scale === 'points') return Math.round(now) >= 15 ? 15 : Math.round(now) + 0.5;
  return Math.min(100, Math.ceil(now / 5) * 5 + 5);
}

export interface CloseCall {
  subject: Subject;
  /** On the report now, and with that mark. */
  now: number;
  next: number;
  need: number;
}

/** How much better than usual the next mark may have to be for it to count as close. */
const WITHIN: Record<MarkScale, number> = { marks: 1, points: 2, percent: 0 };

/**
 * Subjects where one ordinary test is enough for the better grade on the report, the closest first. Where written and
 * oral marks have shares of their own, one mark more is not that simple to work out, so those are left out.
 */
export function closeCalls(subjects: readonly Subject[], written: Record<string, number> = {}): CloseCall[] {
  return subjects.flatMap((s): (CloseCall & { gap: number })[] => {
    const now = finalMark(s.average);
    const next = s.scale === 'marks' ? now - 1 : now + 1;
    if (s.marks.length < 2 || written[s.key] !== undefined || s.scale === 'percent' || next < 1 || next > 15) return [];
    // 2.49 is still a 2, and 9.5 are 10 points.
    const need = neededMark(s.marks, 1, s.scale === 'marks' ? next + 0.49 : next - 0.5);
    if (typeof need !== 'number') return [];
    const gap = s.scale === 'marks' ? s.average - need : need - s.average;
    return gap <= WITHIN[s.scale] ? [{ subject: s, now, next, need, gap }] : [];
  }).sort((a, b) => a.gap - b.gap).map(({ gap: _, ...call }) => call);
}

// ---------- reading and merging ----------

export function readMarks(raw: unknown): Mark[] {
  const out = new Map<string, Mark>();
  for (const item of Array.isArray(raw) ? (raw as (Partial<Mark> | null)[]) : []) {
    if (!item || typeof item.id !== 'string' || typeof item.subject !== 'string' || !item.subject.trim() || typeof item.name !== 'string') continue;
    const { id, subject, name, value, scale, weight, date, createdAt, changedAt } = item;
    if (!scale || !SCALES.includes(scale) || typeof value !== 'number' || !inRange(value, scale)) continue;
    if (typeof weight !== 'number' || !(weight > 0 && weight <= 100)) continue;
    if (!isDay(date) || !isTime(createdAt) || !isTime(changedAt)) continue;
    out.set(id, { id, subject, name, value, scale, weight, date, ...(item.oral === true ? { oral: true } : {}), ...(typeof item.test === 'string' && item.test ? { test: item.test } : {}), createdAt, changedAt });
  }
  return byId([...out.values()]);
}

export const mergeMarks = (mine: readonly Mark[], theirs: readonly Mark[], tombstones: Record<string, string>): Mark[] => mergeList(mine, theirs, tombstones, 'mark');

export const touchMarks: (marks: readonly Mark[], now?: Date) => Mark[] = touch;
