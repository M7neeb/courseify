// A study session: everything that is planned for today, one thing after the other. It is only a
// list of what was picked and in which order. What is done is read from the tasks and plans
// themselves, so ticking something off anywhere in the app moves the session on.

import { subjectKey } from './subjects.ts';
import type { Hard } from './types.ts';

export type SessionKind = 'cards' | 'homework' | 'study' | 'review';

export interface SessionItem {
  key: string;
  kind: SessionKind;
  title: string;
  /** May be empty. */
  subject: string;
  minutes: number;
  hard: Hard;
  /** The day it is needed for; empty when there is none. */
  due: string;
}

export interface Session {
  day: string;
  startedAt: number;
  items: SessionItem[];
  /** Put off for later today, in the order they were put off. */
  later: string[];
  /** Left out for today. */
  dropped: string[];
  /** When a break is due: after how many things the last one was. */
  rested: number;
}

/** Work after which a short and a long break are worth it. */
const SHORT = { after: 25, minutes: 5 };
const LONG = { after: 50, minutes: 10 };

/** Cards to warm up, then what is needed first and what is hardest while the head is fresh, reviews to end with. Two things in one subject are kept apart. */
export function orderItems(items: readonly SessionItem[]): SessionItem[] {
  const rank = (x: SessionItem) => (x.kind === 'cards' ? 0 : x.kind === 'review' ? 2 : 1);
  const left = [...items].sort((a, b) => rank(a) - rank(b) || (a.due || '9').localeCompare(b.due || '9') || b.hard - a.hard || b.minutes - a.minutes);
  const out: SessionItem[] = [];
  while (left.length > 0) {
    const last = out.at(-1);
    const next = left[0]!;
    const same = last && last.subject !== '' && subjectKey(last.subject) === subjectKey(next.subject);
    // Only something for the same day may go first.
    const other = same ? left.findIndex((x) => rank(x) === rank(next) && x.due === next.due && subjectKey(x.subject) !== subjectKey(last.subject)) : -1;
    out.push(...left.splice(Math.max(0, other), 1));
  }
  return out;
}

/** Minutes of break after that much work without one; 0 for none. */
export const breakAfter = (worked: number): number => (worked >= LONG.after ? LONG.minutes : worked >= SHORT.after ? SHORT.minutes : 0);

/** Minutes for the rest, with the breaks in between. */
export function sessionMinutes(items: readonly Pick<SessionItem, 'minutes'>[], worked = 0): number {
  let total = 0;
  let run = worked;
  items.forEach((x, i) => {
    total += x.minutes;
    run += x.minutes;
    const pause = i < items.length - 1 ? breakAfter(run) : 0;
    if (pause > 0) {
      total += pause;
      run = 0;
    }
  });
  return total;
}

export const newSession = (items: readonly SessionItem[], day: string, now: number): Session => ({ day, startedAt: now, items: [...items], later: [], dropped: [], rested: 0 });

/** What comes next: in order, with what was put off at the end. */
export function openItems(session: Session, isOpen: (key: string) => boolean): SessionItem[] {
  const open = session.items.filter((x) => isOpen(x.key) && !session.dropped.includes(x.key));
  const at = (x: SessionItem) => session.later.indexOf(x.key);
  return [...open.filter((x) => at(x) < 0), ...open.filter((x) => at(x) >= 0).sort((a, b) => at(a) - at(b))];
}

export const putOff = (session: Session, key: string): Session => ({ ...session, later: [...session.later.filter((x) => x !== key), key] });
export const drop = (session: Session, key: string): Session => ({ ...session, dropped: [...session.dropped.filter((x) => x !== key), key] });

/** Things that came up after the start go to the end. */
export function withNew(session: Session, items: readonly SessionItem[]): Session {
  const known = new Set(session.items.map((x) => x.key));
  const fresh = items.filter((x) => !known.has(x.key));
  return fresh.length > 0 ? { ...session, items: [...session.items, ...fresh] } : session;
}

/** Minutes since the last break, by what was planned for the things done since. */
export function workedSince(session: Session, isDone: (key: string) => boolean): number {
  return session.items.filter((x) => isDone(x.key)).slice(session.rested).reduce((n, x) => n + x.minutes, 0);
}

const KINDS: readonly unknown[] = ['cards', 'homework', 'study', 'review'];
const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);

/** What was kept, or null when it is from another day or broken. */
export function readSession(raw: unknown, today: string): Session | null {
  const s = raw as Partial<Session> | null | undefined;
  if (!s || s.day !== today || typeof s.startedAt !== 'number' || !Array.isArray(s.items)) return null;
  const items = (s.items as (Partial<SessionItem> | null)[]).flatMap((x): SessionItem[] =>
    x && typeof x.key === 'string' && KINDS.includes(x.kind) && typeof x.title === 'string' && typeof x.minutes === 'number' && x.minutes > 0
      ? [{ key: x.key, kind: x.kind!, title: x.title, subject: typeof x.subject === 'string' ? x.subject : '', minutes: x.minutes, hard: x.hard === 1 || x.hard === 3 ? x.hard : 2, due: typeof x.due === 'string' ? x.due : '' }]
      : []);
  if (items.length === 0) return null;
  return { day: today, startedAt: s.startedAt, items, later: strings(s.later), dropped: strings(s.dropped), rested: typeof s.rested === 'number' && s.rested >= 0 ? s.rested : 0 };
}
