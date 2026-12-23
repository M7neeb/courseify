// One line, written the way it is said in class, becomes homework, a test, a date or a note:
// "Mathe S. 43 Nr. 2 bis Freitag", "Klausur ET 19.1. Netzwerke", "Zahnarzt morgen 15:30".

import { dayAfter } from './homework.ts';
import { isDay } from './listRecords.ts';
import { subjectIn, subjectKey, type SubjectInfo } from './subjects.ts';

export type QuickKind = 'homework' | 'test' | 'event' | 'note';
export const QUICK_KINDS: readonly QuickKind[] = ['homework', 'test', 'event', 'note'];

export interface QuickEntry {
  kind: QuickKind;
  /** Empty when none was named. */
  subject: string;
  text: string;
  /** Empty when none was named. */
  day: string;
  /** Dates only. */
  start?: string;
  end?: string;
}

const WEEKDAYS: readonly (readonly string[])[] = [
  ['sonntag', 'so', 'sunday', 'sun'],
  ['montag', 'mo', 'monday', 'mon'],
  ['dienstag', 'di', 'tuesday', 'tue'],
  ['mittwoch', 'mi', 'wednesday', 'wed'],
  ['donnerstag', 'do', 'thursday', 'thu'],
  ['freitag', 'fr', 'friday', 'fri'],
  ['samstag', 'sa', 'saturday', 'sat', 'sonnabend']
];
const MONTHS: readonly (readonly string[])[] = [
  ['januar', 'jan', 'january', 'jänner'], ['februar', 'feb', 'february'], ['märz', 'mär', 'mrz', 'march', 'mar'], ['april', 'apr'], ['mai', 'may'], ['juni', 'jun', 'june'],
  ['juli', 'jul', 'july'], ['august', 'aug'], ['september', 'sep', 'sept'], ['oktober', 'okt', 'october', 'oct'], ['november', 'nov'], ['dezember', 'dez', 'december', 'dec']
];
const month = (word: string): number => MONTHS.findIndex((m) => m.includes(word.toLocaleLowerCase('de').replace('.', ''))) + 1;

// Where a word starts and ends, also next to umlauts.
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
const LEAD = '(?:(?:bis(?:\\s+(?:zum|zur|spätestens))?|zum|zur|für|fuer|am|vom|on|by|due|until|till|for|next|this|nächsten?|naechsten?|kommenden?|diesen?|der|den|dem|the)\\s+){0,3}';
const rx = (body: string) => new RegExp(`${B}${LEAD}(?:${body})${E}`, 'iu');

const LONG_DAYS = WEEKDAYS.flatMap((d) => d.filter((x) => x.length > 3));
/** "Mo", "Fr." count only as they are written in a timetable, with a capital: "do" and "so" are words. */
const SHORT_DAYS = WEEKDAYS.flatMap((d) => d.filter((x) => x.length <= 3)).map((x) => x[0]!.toUpperCase() + x.slice(1));
const NUMBERS: Record<string, number> = { einem: 1, einer: 1, one: 1, a: 1, zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6 };

const valid = (y: number, m: number, d: number): string => {
  const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isDay(day) && new Date(`${day}T12:00:00Z`).getUTCDate() === d ? day : '';
};
/** Without a year it is the next time that day comes. */
function dated(d: number, m: number, year: string | undefined, today: string): string {
  if (year) return valid(year.length === 2 ? 2000 + Number(year) : Number(year), m, d);
  const y = Number(today.slice(0, 4));
  const day = valid(y, m, d);
  return day && day < today ? valid(y + 1, m, d) : day;
}
const weekday = (word: string, today: string): string => {
  const wanted = WEEKDAYS.findIndex((d) => d.includes(word.toLocaleLowerCase('de').replace('.', '')));
  const ahead = (wanted - new Date(`${today}T12:00:00`).getDay() + 7) % 7;
  return dayAfter(today, ahead || 7);
};

interface Found<T> {
  value: T;
  /** The text without the words that said it. */
  rest: string;
}
const take = <T>(text: string, re: RegExp, read: (m: RegExpMatchArray) => T | ''): Found<T> | null => {
  const m = text.match(re);
  const value = m ? read(m) : '';
  return m && value !== '' ? { value, rest: `${text.slice(0, m.index)} ${text.slice(m.index! + m[0].length)}` } : null;
};

function dayIn(text: string, today: string, nextLesson: string): Found<string> | null {
  const names = `${MONTHS.flat().sort((a, b) => b.length - a.length).join('|')}`;
  return (
    take(text, rx('(\\d{4})-(\\d{2})-(\\d{2})'), (m) => valid(Number(m[1]), Number(m[2]), Number(m[3]))) ??
    take(text, new RegExp(`${B}${LEAD}(\\d{1,2})\\.\\s?(\\d{1,2})\\.(?:\\s?(\\d{4}|\\d{2})(?![\\d:.]))?`, 'iu'), (m) => dated(Number(m[1]), Number(m[2]), m[3], today)) ??
    take(text, rx(`(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s+(?:of\\s+)?(${names})\\.?(?:\\s+(\\d{4}))?`), (m) => dated(Number(m[1]), month(m[2]!), m[3], today)) ??
    take(text, rx('übermorgen|uebermorgen|the day after tomorrow'), () => dayAfter(today, 2)) ??
    take(text, rx('morgen|tomorrow|tmrw'), () => dayAfter(today)) ??
    take(text, rx('heute|today|tonight'), () => today) ??
    take(text, rx('in\\s+(\\d{1,3}|\\p{L}+)\\s+(tagen?|days?|wochen?|weeks?)'), (m) => {
      const n = Number(m[1]) || NUMBERS[m[1]!.toLocaleLowerCase('de')];
      return n ? dayAfter(today, /^[tT]|^d/i.test(m[2]!) ? n : n * 7) : '';
    }) ??
    take(text, rx('nächste\\s+stunde|nächstes\\s+mal|naechste\\s+stunde|nächsten\\s+unterricht|next\\s+(?:lesson|class)|lesson'), () => nextLesson) ??
    take(text, rx('nächste\\s+woche|naechste\\s+woche|next\\s+week|week'), () => dayAfter(weekday('montag', today), 0)) ??
    take(text, rx(LONG_DAYS.join('|')), (m) => weekday(m[0].trim().split(/\s+/).at(-1)!, today)) ??
    // Written with a capital, and at the end or after "bis": "bis Fr", "S. 43 Fr."
    take(text, new RegExp(`(?:${B}(?:[Bb]is|[Aa]m|[Zz]um|[Oo]n|[Bb]y|[Dd]ue)\\s+(${SHORT_DAYS.join('|')})\\.?${E})|(?:${B}(${SHORT_DAYS.join('|')})\\.?\\s*$)`, 'u'), (m) => weekday(m[1] ?? m[2]!, today))
  );
}

const clock = (h: string, m = '00'): string => (Number(h) < 24 && Number(m) < 60 ? `${h.padStart(2, '0')}:${m}` : '');
function timeIn(text: string): Found<{ start: string; end?: string }> | null {
  const from = '(?:(?:um|von|ab|at|from)\\s+)?';
  return (
    take(text, new RegExp(`${B}${from}(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:-|–|bis|to)\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:uhr|h|o'clock)${E}`, 'iu'), (m) => {
      const [start, end] = [clock(m[1]!, m[2]), clock(m[3]!, m[4])];
      return start && end > start ? { start, end } : '';
    }) ??
    take(text, new RegExp(`${B}${from}(\\d{1,2}):(\\d{2})\\s*(?:-|–|bis|to)\\s*(\\d{1,2}):(\\d{2})${E}`, 'iu'), (m) => {
      const [start, end] = [clock(m[1]!, m[2]), clock(m[3]!, m[4])];
      return start && end > start ? { start, end } : '';
    }) ??
    take(text, new RegExp(`${B}${from}(\\d{1,2})(?::(\\d{2}))?(\\s*pm|am)${E}`, 'iu'), (m) => {
      const start = clock(String((Number(m[1]) % 12) + (m[3]!.trim().toLowerCase() === 'pm' ? 12 : 0)), m[2]);
      return start ? { start } : '';
    }) ??
    take(text, new RegExp(`${B}${from}(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:uhr|o'clock)${E}`, 'iu'), (m) => (clock(m[1]!, m[2]) ? { start: clock(m[1]!, m[2]) } : '')) ??
    take(text, new RegExp(`${B}${from}(\\d{1,2}):(\\d{2})${E}`, 'iu'), (m) => (clock(m[1]!, m[2]) ? { start: clock(m[1]!, m[2]) } : ''))
  );
}

const TEST = new RegExp(`${B}(?:klausur(?:en)?|klassenarbeit|kursarbeit|schulaufgabe|arbeit|ka|prüfung|pruefung|leistungsnachweis|\\p{L}*test|exam|quiz)${E}`, 'iu');
/** Words that only say it is a test. "Vokabeltest" says more and stays. */
const PLAIN_TEST = new RegExp(`${B}(?:klausur|klassenarbeit|kursarbeit|schulaufgabe|arbeit|ka|prüfung|pruefung|test|exam)${E}`, 'iu');
const EVENT = new RegExp(`${B}(?:termin|training|treffen|arzt|\\p{L}+arzt|geburtstag|elternabend|elternsprechtag|konzert|party|ausflug|klassenfahrt|probe|spiel|ferien|appointment|dentist|doctor|birthday|meeting|practice|trip|concert)${E}`, 'iu');
const NOTE = new RegExp(`${B}(?:notiz|note|merken|merke|kommt\\s+dran|kommt\\s+sicher|wichtig|achtung|remember|important)${E}`, 'iu');
const NOTE_LABEL = /^\s*(?:notiz|note)\s*:?\s+/iu;
const HOMEWORK_LABEL = /^\s*(?:hausaufgaben?|ha|hü|homework|hw)\s*:?\s+/iu;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tidy = (text: string): string =>
  text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, '')
    .replace(/^(?:in|für|for)\s+/iu, '')
    .trim();
/** "Referat am 5.1." without the day must not end in "am". */
const loose = (text: string): string => text.replace(/\s+(?:bis|am|um|für|on|by|at|due|in)\s*$/iu, '');
const capital = (text: string): string => (text ? text[0]!.toLocaleUpperCase('de') + text.slice(1) : text);

export interface QuickHelp {
  today: string;
  subjects: readonly SubjectInfo[];
  /** The day of the next lesson in a subject. */
  nextLesson: (subject: string) => string | null;
  /** The school's own short forms: ET for Elektrotechnik. They count only as they are written. */
  shorts?: ReadonlyMap<string, string>;
  /** The lesson that is on: what is written now is most likely about it. */
  now?: string;
}

export function quickEntry(line: string, { today, subjects, nextLesson, shorts, now = '' }: QuickHelp): QuickEntry {
  const words = line.split(/[^\p{L}\p{N}/-]+/u).filter(Boolean);
  const short = words.find((w) => shorts?.has(w)) ?? '';
  const named = subjectIn(line, subjects) || (shorts?.get(short) ?? '');
  let rest = line.replace(NOTE_LABEL, '').replace(HOMEWORK_LABEL, '');
  const time = timeIn(rest);
  if (time) rest = time.rest;
  const next = (named || now) && nextLesson(named || now);
  const day = dayIn(rest, today, next || '');
  if (day) rest = day.rest;
  if (day || time) rest = loose(rest);

  const test = TEST.test(line);
  const kind: QuickKind = NOTE_LABEL.test(line) ? 'note' : HOMEWORK_LABEL.test(line) ? 'homework' : test ? 'test' : EVENT.test(line) || (time && !named) ? 'event' : NOTE.test(line) && !day ? 'note' : 'homework';
  const subject = named || (kind === 'homework' || kind === 'note' ? now : '');

  // The subject and "Klausur" are shown on their own, so they need not stand in the text as well.
  if (named && kind !== 'event') {
    const forms = [named, ...words.filter((w) => subjectKey(w) === subjectKey(named) || shorts?.get(w) === named)];
    for (const form of forms.sort((a, b) => b.length - a.length)) {
      const less = rest.replace(new RegExp(`${B}(?:in\\s+|für\\s+|for\\s+)?${escape(form)}${E}\\s*[:,-]?`, form.length <= 3 ? 'u' : 'iu'), ' ');
      if (tidy(less)) rest = less;
      else if (kind === 'test') rest = '';
      if (less !== rest) break;
    }
  }
  if (kind === 'test') {
    const less = rest.replace(PLAIN_TEST, ' ').replace(/(?<![\p{L}])(?:über|ueber|about)(?![\p{L}])/iu, ' ');
    if (subject || tidy(less)) rest = less;
  }
  return {
    kind,
    subject,
    text: capital(tidy(rest)),
    day: day?.value ?? '',
    ...(time && kind === 'event' ? { start: time.value.start, ...(time.value.end ? { end: time.value.end } : {}) } : {})
  };
}

/** The day it goes to when none was named: homework to the next lesson, everything else to today. */
export const usualDay = (kind: QuickKind, subject: string, { today, nextLesson }: Pick<QuickHelp, 'today' | 'nextLesson'>): string =>
  kind === 'homework' ? ((subject && nextLesson(subject)) || dayAfter(today)) : today;
