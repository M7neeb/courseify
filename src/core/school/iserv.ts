// IServ has no interface for other apps, so this reads what its own pages use: the calendar feed and
// the table of exercises. What it can't make sense of is left out.

import type { SchoolEvent, SchoolNews, SchoolTask } from './types.ts';
import { plain, soundsLikeTest } from './text.ts';

type Obj = Record<string, unknown>;

/** The fields of the sign-in form, hidden ones included. */
export function formFields(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [input] of html.matchAll(/<input\b[^>]*>/gi)) {
    const attr = (name: string) => {
      const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(input);
      return m ? (m[1] ?? m[2] ?? m[3] ?? '') : null;
    };
    const name = attr('name');
    const type = attr('type')?.toLowerCase();
    if (!name || ((type === 'checkbox' || type === 'radio') && !/\schecked\b/i.test(input))) continue;
    out[name] = plain(attr('value') ?? '', 4000);
  }
  return out;
}

const DAY = /^(\d{4}-\d{2}-\d{2})/;
const CLOCK = /T(\d{2}:\d{2})/;

/** One day back: feeds name the first day that no longer belongs to it. */
function before(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** The entries of a feed: a plain list, or one list for each calendar. Null when it is something else. */
export function feedEntries(raw: unknown): Obj[] | null {
  if (Array.isArray(raw)) return raw.filter((e): e is Obj => !!e && typeof e === 'object');
  if (!raw || typeof raw !== 'object') return null;
  const lists = Object.values(raw).filter(Array.isArray);
  return lists.length > 0 || Object.keys(raw).length === 0 ? lists.flatMap((l) => feedEntries(l) ?? []) : null;
}

/** The calendar feed. Its times are the school's own, so they are taken as they stand. */
export function readIservCalendar(raw: unknown): { events: SchoolEvent[]; tasks: SchoolTask[] } {
  const events: SchoolEvent[] = [];
  const tasks: SchoolTask[] = [];
  for (const e of feedEntries(raw) ?? []) {
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    const [start, end] = [text(e.start), text(e.end)];
    const day = DAY.exec(start)?.[1];
    const title = plain(e.title ?? e.summary ?? e.subject, 120);
    if (!day || !title) continue;
    const whole = e.allDay === true || !CLOCK.test(start);
    const lastRaw = DAY.exec(end)?.[1] ?? day;
    const last = whole && lastRaw > day ? before(lastRaw) : lastRaw;
    const id = `iserv-${text(e.uid) || text(e.id) || title}-${day}`;
    if (soundsLikeTest(title)) {
      const [from, to] = [CLOCK.exec(start)?.[1], CLOCK.exec(end)?.[1]];
      const detail = [!whole && from ? `${from}${to ? `–${to}` : ''}` : '', plain(e.location, 80), plain(e.description, 300)].filter(Boolean).join(', ');
      tasks.push({ id, kind: 'test', subject: '', text: title, due: day, ...(detail ? { detail } : {}) });
    } else {
      const [from, to] = [CLOCK.exec(start)?.[1], CLOCK.exec(end)?.[1]];
      const note = [plain(e.location, 80), plain(e.description, 300)].filter(Boolean).join('. ');
      events.push({ id, title, day, ...(last > day ? { end: last } : {}), ...(!whole && from ? { start: from, ...(to ? { endTime: to } : {}) } : {}), ...(note ? { note } : {}), ...(e.holiday === true || /\b(\w*ferien|feiertag|unterrichtsfrei|schulfrei)\b/i.test(title) ? { free: true } : {}) });
    }
  }
  return { events, tasks };
}

/** The exercises page. Null when it has no table of exercises, which is also there when it is empty. */
export function readExercises(html: string, origin = ''): SchoolTask[] | null {
  const table = /<table\b[^>]*\bid\s*=\s*["']?crud-table["']?[\s\S]*?<\/table>/i.exec(html)?.[0] ?? (/\/exercise\/show\/\d+/.test(html) ? html : null);
  // An empty list is a sentence instead of a table.
  if (table === null) return /(keine|no)\s+(\w+\s+)?(aufgaben|einträge|daten|exercises|entries|data)/i.test(plain(html, 200_000)) ? [] : null;
  return [...table.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].flatMap(([row]): SchoolTask[] => {
    const cells = [...row.matchAll(/<td\b[\s\S]*?<\/td>/gi)].map((m) => m[0]);
    const at = cells.findIndex((c) => /\/exercise\/show\/\d+/.test(c));
    const id = /\/exercise\/show\/(\d+)/.exec(cells[at] ?? '')?.[1];
    const text = plain(cells[at], 200);
    const dates = cells.filter((_, i) => i !== at).flatMap((c) => {
      const iso = /data-(?:date|sort|order)\s*=\s*["'](\d{4}-\d{2}-\d{2})/i.exec(c)?.[1];
      const written = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/.exec(plain(c));
      return iso ? [iso] : written ? [`${written[3]}-${written[2]!.padStart(2, '0')}-${written[1]!.padStart(2, '0')}`] : [];
    });
    // The later of the two dates is when it has to be handed in.
    const due = dates.sort().at(-1);
    const done = /glyphicon-ok|fa-check|icon-check|\b(erledigt|abgegeben)\b/i.test(cells.slice(at + 1).join(' '));
    return id && text && due ? [{ id: `iserv-x${id}`, kind: soundsLikeTest(text) ? 'test' : 'homework', subject: '', text, due, ...(done ? { done: true } : {}), ...(origin ? { link: `${origin}/iserv/exercise/show/${id}` } : {}) }] : [];
  });
}

/** What the page of one exercise says there is to do. */
export function readExercise(html: string): string {
  const after = /(?:Beschreibung|Description)\s*:?\s*<\/(?:th|dt|h\d|div|strong|label|span)>([\s\S]{0,20000})/i.exec(html)?.[1];
  const block = after && /<(td|dd|div|p)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(after)?.[2];
  return plain(block, 600);
}

/** /iserv/user/api/notifications */
export function readNotices(raw: unknown, origin: string): SchoolNews[] | null {
  const root = raw as Obj | null;
  const data = (root?.data ?? root) as Obj | null;
  const list = data?.notifications;
  if (!Array.isArray(list)) return null;
  return (list as (Obj | null)[]).flatMap((n): SchoolNews[] => {
    const day = typeof n?.date === 'string' ? DAY.exec(n.date)?.[1] : undefined;
    const title = plain(n?.title, 160);
    const text = plain(n?.content ?? n?.message, 600);
    if (!n || !day || !(title || text)) return [];
    return [{ id: `iserv-n${n.id}`, kind: 'notice', title: title || text, text: title ? text : '', day, unread: true, ...inside(n.url, origin) }];
  });
}

/** Mails by sender and subject; what is in them stays in IServ. */
export function readMails(raw: unknown, origin: string): SchoolNews[] | null {
  const root = raw as Obj | null;
  const list = root?.items ?? root?.data;
  if (!Array.isArray(list)) return null;
  return (list as (Obj | null)[]).flatMap((m): SchoolNews[] => {
    const seconds = Number(m?.date);
    const day = typeof m?.date === 'string' && DAY.test(m.date) ? DAY.exec(m.date)![1]! : seconds > 1e9 ? new Date(seconds * 1000).toISOString().slice(0, 10) : '';
    if (!m || !day) return [];
    const sender = (Array.isArray(m.from) ? m.from[0] : m.from) as Obj | string | undefined;
    const from = plain(typeof sender === 'string' ? sender : (sender?.personal ?? sender?.name ?? sender?.bare_address), 80);
    const uid = (m.id as Obj | undefined)?.uid ?? m.uid ?? m.messageId;
    return [{ id: `iserv-m${uid}`, kind: 'message', title: plain(m.subject, 160) || '–', text: '', day, link: `${origin}/iserv/mail`, ...(from ? { from } : {}), ...((m.read ?? m.seen) === false ? { unread: true } : {}) }];
  });
}

/** Only links that stay on the school's own server. */
function inside(url: unknown, origin: string): { link?: string } {
  if (typeof url !== 'string' || !URL.canParse(url, origin)) return {};
  const u = new URL(url, origin);
  return u.origin === origin ? { link: u.href } : {};
}
