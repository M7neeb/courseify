// What the learner's own lists (marks, homework, timetable) share: ids, dates and joining devices.

export interface Dated {
  id: string;
  createdAt: string;
  changedAt: string;
}

export function dated(now: Date): Dated {
  const at = now.toISOString();
  return { id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: at, changedAt: at };
}

export const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && isTime(v);

/** The newer change of each entry; one deleted after its last change stays away. */
export function mergeList<T extends Dated>(mine: readonly T[], theirs: readonly T[], tombstones: Record<string, string>, prefix: string): T[] {
  const out = new Map(mine.map((x) => [x.id, x]));
  for (const other of theirs) {
    const own = out.get(other.id);
    if (!own || other.changedAt > own.changedAt) out.set(other.id, other);
  }
  return byId([...out.values()].filter((x) => (tombstones[`${prefix}:${x.id}`] ?? '') < x.changedAt));
}

export const byId = <T extends { id: string }>(list: T[]): T[] => list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** Dates entries as changed now, so they win over an older deletion on another device. */
export const touch = <T extends Dated>(list: readonly T[], now: Date = new Date()): T[] => list.map((x) => ({ ...x, changedAt: now.toISOString() }));
