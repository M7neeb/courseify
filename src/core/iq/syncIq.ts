import type { IqAttempt } from './attempt.ts';

export interface IqRecord {
  attempts: IqAttempt[];
  /** Puzzle ids this device has shown, so a retake can prefer new ones. */
  seen: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function looksLikeAttempt(v: unknown): v is IqAttempt {
  return (
    isObject(v) &&
    typeof v.id === 'string' &&
    typeof v.startedAt === 'string' &&
    isObject(v.form) &&
    Array.isArray(v.responses) &&
    Array.isArray(v.partOrder) &&
    (v.lang === 'en' || v.lang === 'de')
  );
}

export function readIq(raw: unknown): IqRecord {
  if (!isObject(raw)) return { attempts: [], seen: [] };
  const attempts = Array.isArray(raw.attempts) ? raw.attempts.filter(looksLikeAttempt) : [];
  const seen = Array.isArray(raw.seen) ? raw.seen.filter((s): s is string => typeof s === 'string') : [];
  return { attempts, seen };
}

const sorted = (r: IqRecord): IqRecord => ({
  attempts: [...r.attempts].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  seen: [...new Set(r.seen)].sort()
});

/**
 * Finished attempts from both sides are kept. An attempt still in progress stays on the device where
 * it started, since only that device can carry on with it.
 */
export function mergeIq(local: IqRecord | undefined, remote: IqRecord | undefined): IqRecord {
  const l = readIq(local);
  const r = readIq(remote);
  const out = new Map<string, IqAttempt>();
  for (const a of l.attempts) out.set(a.id, a);
  for (const a of r.attempts) {
    if (!a.finishedAt) continue;
    const mine = out.get(a.id);
    if (!mine || !mine.finishedAt) out.set(a.id, a);
  }
  return sorted({ attempts: [...out.values()], seen: [...l.seen, ...r.seen] });
}

/** A restored backup adds its attempts; one from before the IQ test existed changes nothing. */
export function restoreIq(current: IqRecord | undefined, fromBackup: IqRecord | undefined): IqRecord {
  if (fromBackup === undefined) return readIq(current);
  const c = readIq(current);
  const b = readIq(fromBackup);
  const out = new Map<string, IqAttempt>();
  for (const a of b.attempts) if (a.finishedAt) out.set(a.id, a);
  for (const a of c.attempts) out.set(a.id, a);
  return sorted({ attempts: [...out.values()], seen: [...c.seen, ...b.seen] });
}
