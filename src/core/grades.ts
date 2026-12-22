// School marks: averages per subject and the mark needed next.

import type { Mark, MarkScale } from './types.ts';
export type { Mark, MarkScale } from './types.ts';

export const SCALES: readonly MarkScale[] = ['marks', 'points', 'percent'];
export const WEIGHTS: readonly number[] = [0.5, 1, 2, 3, 4];

/** German school marks run from 1 (best) to 6, sixth-form points from 0 to 15 (best). */
const RANGE: Record<MarkScale, [low: number, high: number]> = { marks: [1, 6], points: [0, 15], percent: [0, 100] };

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

export function addMark(marks: readonly Mark[], mark: NewMark, now: Date = new Date()): Mark[] {
  const at = now.toISOString();
  const id = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return [...marks, { ...mark, subject: mark.subject.trim(), name: mark.name.trim(), id, createdAt: at, changedAt: at }];
}

export function editMark(marks: readonly Mark[], id: string, mark: NewMark, now: Date = new Date()): Mark[] {
  return marks.map((m) => (m.id === id ? { ...m, ...mark, subject: mark.subject.trim(), name: mark.name.trim(), changedAt: now.toISOString() } : m));
}

export function average(marks: readonly Pick<Mark, 'value' | 'weight'>[]): number | null {
  const weight = marks.reduce((sum, m) => sum + m.weight, 0);
  return weight > 0 ? clean(marks.reduce((sum, m) => sum + m.value * m.weight, 0) / weight) : null;
}

export interface Subject {
  subject: string;
  scale: MarkScale;
  /** Newest first. */
  marks: Mark[];
  average: number;
}

export function subjectList(marks: readonly Mark[]): Subject[] {
  const groups = new Map<string, Mark[]>();
  for (const m of marks) {
    const key = `${m.scale}:${m.subject.toLocaleLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.values()]
    .map((list) => ({
      subject: list[0]!.subject,
      scale: list[0]!.scale,
      marks: [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      average: average(list)!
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

// ---------- reading and merging ----------

const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function readMarks(raw: unknown): Mark[] {
  const out = new Map<string, Mark>();
  for (const item of Array.isArray(raw) ? (raw as (Partial<Mark> | null)[]) : []) {
    if (!item || typeof item.id !== 'string' || typeof item.subject !== 'string' || !item.subject.trim() || typeof item.name !== 'string') continue;
    const { id, subject, name, value, scale, weight, date, createdAt, changedAt } = item;
    if (!scale || !SCALES.includes(scale) || typeof value !== 'number' || !inRange(value, scale)) continue;
    if (typeof weight !== 'number' || !(weight > 0 && weight <= 100)) continue;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isDate(createdAt) || !isDate(changedAt)) continue;
    out.set(id, { id, subject, name, value, scale, weight, date, createdAt, changedAt });
  }
  return [...out.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function mergeMarks(mine: readonly Mark[], theirs: readonly Mark[], tombstones: Record<string, string>): Mark[] {
  const out = new Map(mine.map((m) => [m.id, m]));
  for (const other of theirs) {
    const own = out.get(other.id);
    if (!own || other.changedAt > own.changedAt) out.set(other.id, other);
  }
  return readMarks([...out.values()].filter((m) => (tombstones[`mark:${m.id}`] ?? '') < m.changedAt));
}

/** Dates marks as changed now, so they win over an older deletion on another device. */
export const touchMarks = (marks: readonly Mark[], now: Date = new Date()): Mark[] => marks.map((m) => ({ ...m, changedAt: now.toISOString() }));
