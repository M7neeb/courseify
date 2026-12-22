// The focus timer's rules. A run is only a start time and a length, so it goes on while the app is
// closed or the phone is locked.

import type { ActivityDay } from './activity.ts';
import { subjectKey } from './subjects.ts';

export interface FocusRun {
  startedAt: number;
  minutes: number;
  kind: 'work' | 'break';
  /** The school subject it is for. */
  subject?: string;
  /** The study session of a test plan it was started for. */
  step?: FocusStep;
}

export interface FocusStep {
  task: string;
  /** Empty for the look over everything. */
  topic: string;
  title: string;
}

export const WORK_LENGTHS = [15, 25, 45, 60];
export const BREAK_LENGTHS = [5, 10];
/** Shorter runs aren't kept: a day of study shouldn't hang on a timer that was only started. */
export const KEEP_MINUTES = 10;

export const endOf = (run: FocusRun): number => run.startedAt + run.minutes * 60_000;
export const leftMs = (run: FocusRun, now: number): number => Math.min(run.minutes * 60_000, Math.max(0, endOf(run) - now));

/** Whole minutes to count when a run ends or is stopped at `now`; 0 for breaks and short runs. */
export function minutesToKeep(run: FocusRun, now: number): number {
  if (run.kind !== 'work') return 0;
  const done = Math.min(run.minutes, Math.floor((now - run.startedAt) / 60_000));
  return done >= KEEP_MINUTES ? done : 0;
}

function readStep(raw: unknown): FocusStep | null {
  const s = raw as Partial<FocusStep> | null | undefined;
  return s && typeof s.task === 'string' && s.task && typeof s.topic === 'string' && typeof s.title === 'string' ? { task: s.task, topic: s.topic, title: s.title } : null;
}

export function readRun(raw: unknown): FocusRun | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { startedAt, minutes, kind, subject, step: rawStep } = raw as Record<string, unknown>;
  const step = readStep(rawStep);
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt) || typeof minutes !== 'number' || !(minutes > 0 && minutes <= 180)) return null;
  return kind === 'work' || kind === 'break' ? { startedAt, minutes, kind, ...(typeof subject === 'string' && subject ? { subject } : {}), ...(step && kind === 'work' ? { step } : {}) } : null;
}

export function withFocus(day: ActivityDay, minutes: number, run: Pick<FocusRun, 'startedAt' | 'subject'>): ActivityDay {
  return { ...day, focus: (day.focus ?? 0) + minutes, runs: [...(day.runs ?? []), { at: run.startedAt, minutes, ...(run.subject ? { subject: run.subject } : {}) }] };
}

/** Minutes by subject over some days, most first. */
export function focusBySubject(days: readonly (ActivityDay | undefined)[]): { key: string; name: string; minutes: number }[] {
  const sums = new Map<string, { key: string; name: string; minutes: number }>();
  for (const run of days.flatMap((d) => d?.runs ?? [])) {
    if (!run.subject) continue;
    const key = subjectKey(run.subject);
    const sum = sums.get(key) ?? { key, name: run.subject, minutes: 0 };
    sums.set(key, { ...sum, minutes: sum.minutes + run.minutes });
  }
  return [...sums.values()].sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
}

/** "24:09", or "1:00:00" from an hour up. */
export function clockText(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const mm = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}
