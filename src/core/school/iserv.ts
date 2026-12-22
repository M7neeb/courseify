// IServ has no interface for other apps, so this reads what its own pages use: the calendar feed and
// the table of exercises. What it can't make sense of is left out.

import type { SchoolEvent, SchoolTask } from './types.ts';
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

/** The calendar feed. Its times are the school's own, so they are taken as they stand. */
export function readIservCalendar(raw: unknown): { events: SchoolEvent[]; tasks: SchoolTask[] } {
  const events: SchoolEvent[] = [];
  const tasks: SchoolTask[] = [];
  for (const e of Array.isArray(raw) ? (raw as (Obj | null)[]) : []) {
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    const [start, end] = [text(e?.start), text(e?.end)];
    const day = DAY.exec(start)?.[1];
    const title = plain(e?.title, 120);
    if (!e || !day || !title) continue;
    const whole = e.allDay === true || !CLOCK.test(start);
    const lastRaw = DAY.exec(end)?.[1] ?? day;
    const last = whole && lastRaw > day ? before(lastRaw) : lastRaw;
    const id = `iserv-${text(e.uid) || text(e.id) || title}-${day}`;
    if (soundsLikeTest(title)) tasks.push({ id, kind: 'test', subject: '', text: title, due: day });
    else {
      const [from, to] = [CLOCK.exec(start)?.[1], CLOCK.exec(end)?.[1]];
      events.push({ id, title, day, ...(last > day ? { end: last } : {}), ...(!whole && from ? { start: from, ...(to ? { endTime: to } : {}) } : {}), ...(plain(e.location, 80) ? { note: plain(e.location, 80) } : {}) });
    }
  }
  return { events, tasks };
}

/** The table on the exercises page: title, start, due, tags. */
export function readExercises(html: string): SchoolTask[] {
  const table = /<table\b[^>]*id\s*=\s*["']crud-table["'][\s\S]*?<\/table>/i.exec(html)?.[0] ?? '';
  return [...table.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].flatMap(([row]): SchoolTask[] => {
    const cells = [...row.matchAll(/<td\b[\s\S]*?<\/td>/gi)].map((m) => m[0]);
    const id = /\/exercise\/show\/(\d+)/.exec(cells[0] ?? '')?.[1];
    const text = plain(cells[0], 200);
    const dates = cells.slice(1).flatMap((c) => {
      const iso = /data-(?:date|sort|order)\s*=\s*["'](\d{4}-\d{2}-\d{2})/i.exec(c)?.[1];
      const written = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/.exec(plain(c));
      return iso ? [iso] : written ? [`${written[3]}-${written[2]!.padStart(2, '0')}-${written[1]!.padStart(2, '0')}`] : [];
    });
    // The later of the two dates is when it has to be handed in.
    const due = dates.sort().at(-1);
    return id && text && due ? [{ id: `iserv-x${id}`, kind: 'homework', subject: '', text, due }] : [];
  });
}
