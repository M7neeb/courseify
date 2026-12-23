// Drill counts and milestone dates: how they are read from a file and joined.

import { isDay } from './listRecords.ts';

/** Drill stats as the Drills page keeps them (same shape as `DrillStat`). */
export interface SyncDrillStat {
  solved: number;
  best: number;
  level?: 1 | 2 | 3;
  /** YYYY-MM-DD */
  last?: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
function count(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

export function mergeKeyed<T>(primary: Record<string, T>, other: Record<string, T>, pick: (a: T, b: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...primary };
  for (const [key, value] of Object.entries(other ?? {})) {
    out[key] = key in out ? pick(out[key] as T, value) : value;
  }
  return out;
}

export function readDrills(raw: unknown): Record<string, SyncDrillStat> {
  const out: Record<string, SyncDrillStat> = {};
  if (!isObject(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (!isObject(value)) continue;
    const stat: SyncDrillStat = { solved: count(value.solved), best: count(value.best) };
    if (value.level === 1 || value.level === 2 || value.level === 3) stat.level = value.level;
    if (isDay(value.last)) stat.last = value.last;
    out[id] = stat;
  }
  return out;
}

export function readStringMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isObject(raw)) return out;
  for (const [key, value] of Object.entries(raw)) if (typeof value === 'string') out[key] = value;
  return out;
}

export function mergeDrills(l: Record<string, SyncDrillStat>, r: Record<string, SyncDrillStat>): Record<string, SyncDrillStat> {
  return mergeKeyed(l, r, (a, b) => {
    const out: SyncDrillStat = { solved: Math.max(a.solved, b.solved), best: Math.max(a.best, b.best) };
    const level = a.level ?? b.level;
    if (level) out.level = level;
    const last = [a.last, b.last].filter(isDay).sort().at(-1);
    if (last) out.last = last;
    return out;
  });
}

/** The earlier date is when a milestone was really reached. */
export function mergeMilestones(l: Record<string, string>, r: Record<string, string>): Record<string, string> {
  return mergeKeyed(l, r, (a, b) => (b < a ? b : a));
}
