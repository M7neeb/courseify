// Reads a calendar file (RFC 5545): the private links of Untis, IServ and Moodle, or a saved file.

import { daysBetween } from '../goals.ts';
import { dayAfter } from '../homework.ts';
import { joinLessons } from './untis.ts';
import { dayOf, plain, soundsLikeTest, timeOf } from './text.ts';
import type { SchoolData, SchoolEvent } from './types.ts';

interface Raw {
  uid: string;
  title: string;
  note: string;
  place: string;
  day: string;
  time: string;
  lastDay: string;
  endTime: string;
  rule: Record<string, string>;
  skip: Set<string>;
  cancelled: boolean;
  /** Set on a single time that was moved: the day it belongs to. */
  instead: string;
}

const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

/** "20261222T073000Z", "20261222T073000" or "20261222" as the day and time on this device. */
function when(value: string): { day: string; time: string } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{0,2}(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, utc] = m;
  if (h === undefined) return { day: `${y}-${mo}-${d}`, time: '' };
  if (!utc) return { day: `${y}-${mo}-${d}`, time: `${h}:${mi}` };
  const at = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)));
  return { day: dayOf(at), time: timeOf(at) };
}

function events(ics: string): Raw[] {
  const lines = ics.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: Raw[] = [];
  let e: Raw | null = null;
  let inner = 0;
  let ends = false;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      e = { uid: '', title: '', note: '', place: '', day: '', time: '', lastDay: '', endTime: '', rule: {}, skip: new Set(), cancelled: false, instead: '' };
      inner = 0;
      ends = false;
      continue;
    }
    if (!e) continue;
    if (line === 'END:VEVENT') {
      if (e.day && e.title) {
        // A whole day ends on the day after its last one.
        if (!e.time && ends && e.lastDay > e.day) e.lastDay = dayAfter(e.lastDay, -1);
        if (!e.lastDay || e.lastDay < e.day) e.lastDay = e.day;
        out.push(e);
      }
      e = null;
      continue;
    }
    if (line.startsWith('BEGIN:')) inner += 1;
    if (line.startsWith('END:')) inner -= 1;
    const m = /^([A-Z-]+)((?:;[^:"]*(?:"[^"]*")?)*):(.*)$/i.exec(line);
    if (!m || inner !== 0) continue;
    const value = m[3]!;
    switch (m[1]!.toUpperCase()) {
      case 'UID': e.uid = value.trim(); break;
      case 'SUMMARY': e.title = plain(unescape(value), 160); break;
      case 'DESCRIPTION': e.note = plain(unescape(value), 200); break;
      case 'LOCATION': e.place = plain(unescape(value), 80); break;
      case 'STATUS': e.cancelled = value.trim().toUpperCase() === 'CANCELLED'; break;
      case 'DTSTART': { const at = when(value); if (at) [e.day, e.time] = [at.day, at.time]; break; }
      case 'DTEND': { const at = when(value); if (at) { [e.lastDay, e.endTime] = [at.day, at.time]; ends = true; } break; }
      case 'RECURRENCE-ID': e.instead = when(value)?.day ?? ''; break;
      case 'EXDATE': for (const v of value.split(',')) { const at = when(v); if (at) e.skip.add(at.day); } break;
      case 'RRULE': e.rule = Object.fromEntries(value.split(';').map((p) => p.split('=') as [string, string]).map(([k, v]) => [k.toUpperCase(), v ?? ''])); break;
    }
  }
  return out;
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** The first days of an entry between two days. */
function starts(e: Raw, from: string, to: string): string[] {
  const { FREQ: freq } = e.rule;
  const length = daysBetween(e.day, e.lastDay);
  if (!freq) return e.day <= to && e.lastDay >= from ? [e.day] : [];
  const every = Math.max(1, Number(e.rule.INTERVAL) || 1);
  const until = e.rule.UNTIL ? (when(e.rule.UNTIL)?.day ?? to) : to;
  let left = Number(e.rule.COUNT) || Infinity;
  const weekdays = (e.rule.BYDAY ?? '').split(',').map((d) => DAYS.indexOf(d.slice(-2))).filter((d) => d >= 0);
  const weekday = (day: string) => new Date(`${day}T12:00:00`).getDay();
  const monday = dayAfter(e.day, -((weekday(e.day) + 6) % 7));
  const [y, m, d] = e.day.split('-').map(Number) as [number, number, number];
  const hit = (day: string): boolean => {
    const [yy, mm, dd] = day.split('-').map(Number) as [number, number, number];
    if (freq === 'DAILY') return daysBetween(e.day, day) % every === 0 && (weekdays.length === 0 || weekdays.includes(weekday(day)));
    if (freq === 'WEEKLY') return Math.floor(daysBetween(monday, day) / 7) % every === 0 && (weekdays.length > 0 ? weekdays.includes(weekday(day)) : weekday(day) === weekday(e.day));
    if (freq === 'MONTHLY') return dd === d && ((yy - y) * 12 + mm - m) % every === 0;
    return freq === 'YEARLY' && dd === d && mm === m && (yy - y) % every === 0;
  };
  const out: string[] = [];
  const last = until < to ? until : to;
  for (let day = e.day; day <= last && left > 0; day = dayAfter(day)) {
    if (!hit(day)) continue;
    left -= 1;
    if (!e.skip.has(day) && dayAfter(day, length) >= from) out.push(day);
  }
  return out;
}

const HANDED_IN = /\b(fällig|abgabe|ist fällig|is due|due date|deadline|closes|endet|wird beendet)\b/i;

/** What a calendar holds between two days. `lessons`: it is a timetable, so what has a time is a lesson. */
export function readIcs(ics: string, from: string, to: string, lessons = false): SchoolData {
  const all = events(ics);
  const moved = new Set(all.filter((e) => e.instead).map((e) => `${e.uid} ${e.instead}`));
  const data: SchoolData = { lessons: [], tasks: [], events: [] };
  for (const e of all) {
    for (const day of starts(e, from, to)) {
      if (!e.instead && moved.has(`${e.uid} ${day}`)) continue;
      const id = `link-${e.uid || e.title}-${e.instead || day}`;
      const last = dayAfter(day, daysBetween(e.day, e.lastDay));
      if (soundsLikeTest(e.title)) {
        if (!e.cancelled) data.tasks.push({ id, kind: 'test', subject: '', text: e.title, due: day });
      } else if (lessons && e.time && e.endTime > e.time && last === day) {
        data.lessons.push({ day, start: e.time, end: e.endTime, subject: e.title, room: e.place, ...(e.cancelled ? { state: 'cancelled' as const } : {}) });
      } else if (e.cancelled) continue;
      else if (HANDED_IN.test(e.title)) data.tasks.push({ id, kind: 'homework', subject: '', text: e.title, due: day });
      else {
        const event: SchoolEvent = { id, title: e.title, day };
        if (last > day) event.end = last;
        if (e.time) event.start = e.time;
        if (e.time && e.endTime && (e.endTime > e.time || last > day)) event.endTime = e.endTime;
        if (e.place || e.note) event.note = e.place || e.note;
        data.events.push(event);
      }
    }
  }
  return { ...data, lessons: joinLessons(data.lessons) };
}

export const isCalendar = (text: string): boolean => /^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text);
