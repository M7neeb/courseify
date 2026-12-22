// Asks a school's app for one thing at a time and notes what became of it.

import type { SchoolPart } from './types.ts';

/** How an answer is built, without anything that stands in it: enough to teach the app a new form. */
export function shapeOf(v: unknown, depth = 4): string {
  if (Array.isArray(v)) return v.length === 0 ? '[]' : `[${shapeOf(v[0], depth - 1)}]`;
  if (v && typeof v === 'object') {
    if (depth <= 0) return '{…}';
    // A key made of digits or an id is content, not form.
    const keys = Object.entries(v).slice(0, 40);
    return `{${[...new Set(keys.map(([k, x]) => `${/^[a-z][a-z_]{0,40}$/i.test(k) ? k : '#'}:${shapeOf(x, depth - 1)}`))].join(',')}}`;
  }
  return v === null ? 'null' : typeof v;
}

/** The same for a page: its tables, forms and lists by their ids and classes. */
export function pageShape(html: string): string {
  const parts = [...html.matchAll(/<(table|form|ul|main|article|section)\b([^>]*)>/gi)].slice(0, 30).map(([, tag, attrs]) => {
    const get = (name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([\\w\\s-]{1,80})["']`, 'i').exec(attrs!)?.[1]?.trim().replace(/\s+/g, '.');
    const [id, cls] = [get('id'), get('class')];
    return `${tag!.toLowerCase()}${id && !/\d{3}/.test(id) ? `#${id}` : ''}${cls ? `.${cls}` : ''}`;
  });
  const heads = [...html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].slice(0, 12).map((m) => m[1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter((x) => /^[\p{L} .]{1,30}$/u.test(x));
  return `${[...new Set(parts)].join(' ')}${heads.length > 0 ? ` th: ${heads.join(', ')}` : ''}`.slice(0, 600) || `text ${html.length}`;
}

/** The order they are shown in, whichever answer came first. */
export const PART_ORDER = ['timetable', 'homework', 'exercises', 'assignments', 'tests', 'marked', 'examplan', 'calendar', 'calendars', 'holidays', 'courses', 'materials', 'marks', 'absences', 'news', 'messages', 'notices', 'mail'];
export const inOrder = (parts: readonly SchoolPart[]): SchoolPart[] => [...parts].sort((a, b) => PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part));

/** "Not there", with the server's own reason: a status or an error code. */
export class NotThere extends Error {}

export class Parts {
  readonly list: SchoolPart[] = [];
  /** `load` gives null for "not there"; `read` gives null for "not a form I know". */
  async take<R, T>(part: string, load: () => Promise<R | null>, read: (raw: R) => T[] | null, shape: (raw: R) => string = shapeOf): Promise<T[]> {
    let why = '';
    const raw = await load().catch((e: unknown) => {
      if (e instanceof NotThere) why = e.message;
      return null;
    });
    const found = raw === null ? null : read(raw);
    this.list.push(raw === null ? { part, state: 'off', n: 0, ...(why ? { shape: why.slice(0, 200) } : {}) } : found ? { part, state: 'ok', n: found.length } : { part, state: 'odd', n: 0, shape: shape(raw).slice(0, 900) });
    return found ?? [];
  }
}
