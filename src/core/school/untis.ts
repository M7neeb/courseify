// WebUntis: signing in the way its phone app does, and reading its answers.
//
// The phone app never sends the password again after the first time. It keeps a key and makes a
// six-digit code from it that is good for half a minute, so that code is all the relay sees.

import type { SchoolData, SchoolLesson, SchoolTask } from './types.ts';
import { plain } from './text.ts';

export interface UntisLogin {
  /** "schoolname.webuntis.com" */
  server: string;
  school: string;
  user: string;
  key: string;
}

export interface UntisSchool {
  server: string;
  school: string;
  name: string;
  address: string;
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function keyBytes(key: string): Uint8Array<ArrayBuffer> | null {
  const clean = key.replace(/[\s=-]/g, '').toUpperCase();
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of clean) {
    const n = BASE32.indexOf(char);
    if (n < 0) return null;
    value = ((value << 5) | n) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 255);
    }
  }
  return out.length > 0 ? new Uint8Array(out) : null;
}

/** The code for this moment (RFC 6238), or null when the key is not one. */
export async function oneTimeCode(key: string, now: number): Promise<string | null> {
  const bytes = keyBytes(key);
  if (!bytes) return null;
  const secret = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const counter = new DataView(new ArrayBuffer(8));
  counter.setUint32(4, Math.floor(now / 30_000));
  const hash = new DataView(await crypto.subtle.sign('HMAC', secret, counter.buffer));
  const code = hash.getUint32(hash.getUint8(19) & 15) & 0x7fffffff;
  return String(code % 1_000_000).padStart(6, '0');
}

export const isUntisServer = (host: unknown): host is string => typeof host === 'string' && /^[a-z0-9-]+(\.[a-z0-9-]+)?\.webuntis\.com$/i.test(host);

/** The text inside the QR code of "Untis Mobile": untis://setschool?url=…&school=…&user=…&key=… */
export function readUntisCode(text: string): UntisLogin | null {
  const query = /^\s*untis:\/\/setschool\/?\?(\S+)\s*$/i.exec(text)?.[1];
  if (!query) return null;
  const q = new URLSearchParams(query);
  const server = (q.get('url') ?? '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const [school, user, key] = [q.get('school') ?? '', q.get('user') ?? '', q.get('key') ?? ''];
  return isUntisServer(server) && school && user && keyBytes(key) ? { server, school, user, key } : null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** 20261222 -> "2026-12-22" */
export function untisDay(v: unknown): string {
  const s = String(v ?? '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : '';
}
/** 730 -> "07:30" */
export function untisTime(v: unknown): string {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isInteger(n) && n >= 0 && n < 2400 && n % 100 < 60 ? `${String(Math.floor(n / 100)).padStart(2, '0')}:${String(n % 100).padStart(2, '0')}` : '';
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Single periods of the same lesson become one, over the short break between them too. */
export function joinLessons(lessons: SchoolLesson[]): SchoolLesson[] {
  const out: SchoolLesson[] = [];
  for (const l of [...lessons].sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start))) {
    const last = out.findLast((x) => x.day === l.day && x.subject === l.subject && x.room === l.room && x.state === l.state && (x.note ?? '') === (l.note ?? ''));
    const gap = last ? minutes(l.start) - minutes(last.end) : -1;
    const between = last && out.some((x) => x !== last && x.day === l.day && x.start >= last.end && x.start < l.start);
    if (last && gap >= 0 && gap <= 10 && !between) last.end = l.end;
    else out.push({ ...l });
  }
  return out;
}

/** The week as the web page asks for it: /api/public/timetable/weekly/data. Null when it is something else. */
export function readWeek(raw: unknown, personId: number): SchoolLesson[] | null {
  const data = obj(obj(obj(obj(raw).data).result).data);
  const periods = obj(data.elementPeriods)[String(personId)];
  if (!Array.isArray(periods)) return null;
  const named = new Map(list(data.elements).map((e) => [`${e.type}:${e.id}`, e]));
  const names = (period: Obj, type: number) =>
    list(period.elements).filter((e) => e.type === type).map((e) => named.get(`${type}:${e.id}`)).flatMap((e) => (e ? [str(e.longName) || str(e.name)] : [])).filter(Boolean);
  return list(periods).flatMap((p): SchoolLesson[] => {
    const [day, start, end] = [untisDay(p.date), untisTime(p.startTime), untisTime(p.endTime)];
    const subject = names(p, 3).join(', ') || plain(p.lessonText, 60) || plain(p.periodText, 60);
    if (!day || !start || !end || end <= start || !subject) return [];
    const is = obj(p.is);
    const cancelled = is.cancelled === true || p.cellState === 'CANCEL';
    const changed = !cancelled && (is.substitution === true || is.roomSubstitution === true || is.shift === true || is.additional === true);
    const note = [plain(p.substText, 120), plain(p.periodText, 120)].filter((x) => x && x !== subject).join('. ');
    return [{ day, start, end, subject, room: list(p.elements).filter((e) => e.type === 4).map((e) => str(named.get(`4:${e.id}`)?.name)).filter(Boolean).join(', '), ...(cancelled ? { state: 'cancelled' as const } : changed ? { state: 'changed' as const } : {}), ...(note ? { note } : {}) }];
  });
}

/** The older answer to getTimetable, which schools without the web timetable still give. */
export function readRpcLessons(raw: unknown): SchoolLesson[] {
  return list(obj(raw).result).flatMap((p): SchoolLesson[] => {
    const [day, start, end] = [untisDay(p.date), untisTime(p.startTime), untisTime(p.endTime)];
    const names = (key: string, long: boolean) => list(p[key]).map((x) => (long ? str(x.longname) : '') || str(x.name)).filter(Boolean).join(', ');
    const subject = names('su', true) || plain(p.lstext, 60);
    if (!day || !start || !end || end <= start || !subject) return [];
    const note = plain(p.substText, 120);
    return [{ day, start, end, subject, room: names('ro', false), ...(p.code === 'cancelled' ? { state: 'cancelled' as const } : p.code === 'irregular' ? { state: 'changed' as const } : {}), ...(note ? { note } : {}) }];
  });
}

/** /api/homeworks/lessons */
export function readHomework(raw: unknown): SchoolTask[] {
  const data = obj(obj(raw).data);
  const subject = new Map(list(data.lessons).map((l) => [l.id, str(l.subject)]));
  return list(data.homeworks).flatMap((h): SchoolTask[] => {
    const due = untisDay(h.dueDate);
    const text = [plain(h.text), plain(h.remark, 120)].filter(Boolean).join('. ');
    // Untis writes "Mathematik (M)".
    const name = (subject.get(h.lessonId) ?? '').replace(/\s*\([^)]*\)$/, '');
    return due && (text || name) && h.id !== undefined ? [{ id: `untis-h${h.id}`, kind: 'homework', subject: name, text: text || name, due, ...(h.completed === true ? { done: true } : {}) }] : [];
  });
}

/** /api/exams */
export function readExams(raw: unknown): SchoolTask[] {
  return list(obj(obj(raw).data).exams).flatMap((e): SchoolTask[] => {
    const due = untisDay(e.examDate);
    const subject = str(e.subject);
    const text = [...new Set([plain(e.name, 120), plain(e.text)])].filter((x) => x && x !== subject).join('. ');
    // Older servers leave the id out.
    return due && (subject || text) ? [{ id: `untis-e${e.id || `${e.examDate}-${e.startTime}-${subject}`}`, kind: 'test', subject, text, due, ...(str(e.grade) ? { mark: str(e.grade) } : {}) }] : [];
  });
}

export function readSchools(raw: unknown): UntisSchool[] {
  return list(obj(obj(raw).result).schools).flatMap((s): UntisSchool[] => (isUntisServer(s.server) && str(s.loginName) ? [{ server: s.server, school: str(s.loginName), name: str(s.displayName) || str(s.loginName), address: str(s.address) }] : []));
}

export const untisData = (lessons: SchoolLesson[], tasks: SchoolTask[]): SchoolData => ({ lessons: joinLessons(lessons), tasks, events: [] });
