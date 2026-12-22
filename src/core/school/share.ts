// The school sign-ins for the learner's other devices. They travel through Drive only locked with a code
// that never leaves the devices: whoever gets into the Google account finds a box without a key.
// Lessons and dates travel open, like the learner's own timetable does.

import { readData } from './merge.ts';
import type { SchoolLogin } from './connect.ts';
import type { SchoolData, SchoolEvent } from './types.ts';

export interface LockedLogins {
  /** When it was locked, or taken back: the newer one counts. */
  at: string;
  salt: string;
  iv: string;
  /** Empty when the learner took the sign-ins back out of Drive. */
  box: string;
}

/** What one connected app last said. */
export type SharedSchool = Record<string, { at: string; data: SchoolData }>;

/** Letters and digits nobody mixes up when typing them over: no I, L, O, U, 0 or 1. */
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const LENGTH = 16;
const ROUNDS = 600_000;

/** Sixteen of thirty signs, about 78 bits: more than anyone can try out. */
export function newCode(): string {
  let code = '';
  while (code.length < LENGTH) {
    // Taking the rest of a division would make some letters likelier, so what does not fit is thrown again.
    const n = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (n < 240) code += LETTERS[n % 30];
  }
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

/** The code as it was meant, or null when it cannot be one. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

const pack = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const unpack = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function keyFrom(code: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const plain = readCode(code);
  if (!plain) throw new Error('code');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(plain), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function lockLogins(logins: readonly SchoolLogin[], code: string, now: Date): Promise<LockedLogins> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(code, salt), new TextEncoder().encode(JSON.stringify(logins)));
  return { at: now.toISOString(), salt: pack(salt), iv: pack(iv), box: pack(new Uint8Array(box)) };
}

/** The sign-ins, or null when the code is not the right one. */
export async function unlockLogins(locked: LockedLogins, code: string): Promise<SchoolLogin[] | null> {
  try {
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unpack(locked.iv) }, await keyFrom(code, unpack(locked.salt)), unpack(locked.box));
    return readLogins(JSON.parse(new TextDecoder().decode(open)));
  } catch {
    return null;
  }
}

const APPS = ['untis', 'moodle', 'iserv', 'link'];
export const readLogins = (raw: unknown): SchoolLogin[] => (Array.isArray(raw) ? (raw as SchoolLogin[]) : []).filter((l) => !!l && typeof l.id === 'string' && APPS.includes(l.app));

export function readLocked(raw: unknown): LockedLogins | null {
  const l = raw as Partial<LockedLogins> | null | undefined;
  return l && [l.at, l.salt, l.iv, l.box].every((x) => typeof x === 'string') ? { at: l.at!, salt: l.salt!, iv: l.iv!, box: l.box! } : null;
}

export const mergeLocked = (a: LockedLogins | null, b: LockedLogins | null): LockedLogins | null => (!a ? b : !b ? a : b.at > a.at ? b : a);

export function readShared(raw: unknown): SharedSchool {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw as Record<string, { at?: unknown; data?: unknown } | null>).flatMap(([id, s]) => {
    const data = readData(s?.data);
    return data && typeof s?.at === 'string' ? [[id, { at: s.at, data }]] : [];
  }));
}

/** App by app, what was fetched last. A disconnected app stays away. */
export function mergeShared(a: SharedSchool, b: SharedSchool, deleted: Record<string, string>): SharedSchool {
  const out = { ...a };
  for (const [id, s] of Object.entries(b)) if (!out[id] || s.at > out[id].at) out[id] = s;
  return Object.fromEntries(Object.entries(out).filter(([id]) => !deleted[`school:${id}`]));
}

/** The same account, however it was connected. */
const account = (l: SchoolLogin): string => JSON.stringify(l.app === 'link' ? [l.app, l.url] : l.app === 'moodle' ? [l.app, l.site] : l.app === 'untis' ? [l.app, l.server, l.school, l.user.toLowerCase()] : [l.app, l.server, l.user.toLowerCase()]);

/** The sign-ins from the box, and those only this device has. */
export function joinLogins(mine: readonly SchoolLogin[], boxed: readonly SchoolLogin[]): SchoolLogin[] {
  const known = new Set(boxed.map(account));
  return [...boxed, ...mine.filter((l) => !known.has(account(l)))];
}

/** Two devices that each connected the same school bring everything twice. */
export function unique<T>(list: readonly T[], key: (item: T) => string): T[] {
  return [...new Map(list.map((x) => [key(x), x])).values()];
}

const firstWord = (title: string): string => /[\p{L}]{4,}/u.exec(title.toLocaleLowerCase('de'))?.[0] ?? title;

/** Two of the school's apps both name the holidays: the longer one stays. Two holidays inside each other with names of their own both stay. */
export function oneHoliday(events: readonly SchoolEvent[]): SchoolEvent[] {
  const end = (e: SchoolEvent) => e.end ?? e.day;
  const days = (e: SchoolEvent) => Date.parse(end(e)) - Date.parse(e.day);
  const kept: SchoolEvent[] = [];
  for (const e of [...events].sort((a, b) => days(b) - days(a) || (a.id < b.id ? 1 : -1))) {
    const same = e.free && kept.some((k) => k.free && k.day <= e.day && end(k) >= end(e) && ((k.day === e.day && end(k) === end(e)) || firstWord(k.title) === firstWord(e.title)));
    if (!same) kept.push(e);
  }
  const stay = new Set(kept);
  return events.filter((e) => stay.has(e));
}
