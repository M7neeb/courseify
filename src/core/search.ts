// Pure course search, shared by the header search box and the Library filter, so the two always
// agree on what "matches". No storage and no DOM, so it is unit tested directly.

import type { SchoolCourse, SchoolLesson, SchoolNews } from './school/types.ts';
import type { CalendarEvent, Course, CourseProgress, GlossaryEntry, Lesson, SubjectNote, Task } from './types.ts';
import { eventsOn } from './events.ts';
import { dayAfter } from './homework.ts';
import { subjectKey, type SubjectInfo } from './subjects.ts';
import { courseGlossary, glossaryTerms, termPattern } from './glossary.ts';
import { LANGS, type Lang } from './localize.ts';
import { plainTex } from './speech.ts';

/** The searchable text of one course: its display title, subject, level and tags. */
export function courseHaystack(course: Course, title: string, tags: string[]): string[] {
  return [title, course.subject ?? '', course.level ?? '', ...tags].filter((value) => value.trim() !== '');
}

/** True when the query matches any part of a course. An empty query matches everything. */
export function courseMatches(course: Course, title: string, tags: string[], query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === '') return true;
  return courseHaystack(course, title, tags).some((value) => value.toLocaleLowerCase().includes(needle));
}

export interface LessonHit {
  courseId: string;
  lessonId: string;
  title: string;
  /** A few words around the match when it was found in the lesson text, not the title. */
  snippet?: string;
}

/** Markdown down to the words a reader sees: no code fences, table pipes, emphasis marks or links. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    // Inline maths as its symbols; a $ followed by a digit is money, not maths.
    .replace(/(?<![\\$])\$([^$\n]+?)\$(?!\d)/g, (_, tex: string) => plainTex(tex))
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, ' ')
    .replace(/[*_`#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function strings(value: unknown, out: string[]): void {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) strings(item, out);
  else if (typeof value === 'object' && value !== null) for (const item of Object.values(value)) strings(item, out);
}

// Questions are left out on purpose: a search result must not give an answer away.
const READING_BLOCKS = new Set(['text', 'callout', 'example', 'flashcards', 'dialogue']);

/** Everything there is to read in a lesson, in every language it was written in. */
export function lessonText(lesson: Lesson): string {
  const parts: string[] = [];
  if (lesson.goal) parts.push(lesson.goal);
  for (const block of lesson.blocks) {
    if (!READING_BLOCKS.has(block.type)) continue;
    strings([block.markdown, block.levels, block.cards, block.lines, block.i18n], parts);
  }
  return plainText(parts.join(' \n '));
}

/** The words of a query, or none when they are all single letters. */
function searchWords(query: string): string[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter((word) => word.length > 0);
  return words.every((word) => word.length < 2) ? [] : words;
}

function snippetAround(text: string, at: number, length: number): string {
  let start = Math.max(0, at - 40);
  let end = Math.min(text.length, at + length + 60);
  if (start > 0) start = text.indexOf(' ', start) + 1 || start;
  if (end < text.length) end = text.lastIndexOf(' ', end) > at + length ? text.lastIndexOf(' ', end) : end;
  return (start > 0 ? '… ' : '') + text.slice(start, end) + (end < text.length ? ' …' : '');
}

/**
 * Lessons that mention the query. A match in the title ranks before a match in the text, and
 * every word of the query has to appear somewhere in the lesson.
 */
export function searchLessons(courses: readonly Course[], query: string, limit = 8): LessonHit[] {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const inTitle: LessonHit[] = [];
  const inText: LessonHit[] = [];
  for (const course of courses) {
    for (const module of course.modules) {
      for (const lesson of module.lessons) {
        const title = lesson.title.toLocaleLowerCase();
        if (words.every((word) => title.includes(word))) {
          inTitle.push({ courseId: course.id, lessonId: lesson.id, title: lesson.title });
          continue;
        }
        if (inText.length >= limit) continue;
        const text = lessonText(lesson);
        const lower = text.toLocaleLowerCase();
        if (!words.every((word) => lower.includes(word) || title.includes(word))) continue;
        // Show the words together where the text has them that way, else the first one found.
        const phrase = words.join(' ');
        const shown = lower.includes(phrase) ? phrase : (words.find((word) => lower.includes(word)) ?? '');
        inText.push({
          courseId: course.id,
          lessonId: lesson.id,
          title: lesson.title,
          snippet: snippetAround(text, lower.indexOf(shown), shown.length)
        });
      }
    }
  }
  return [...inTitle, ...inText].slice(0, limit);
}

export interface SchoolHit {
  href: string;
  title: string;
  sub: string;
  /** The day it is for. */
  day?: string;
  /** Leads out of the app. */
  outside?: boolean;
}

export interface SchoolThings {
  subjects: readonly SubjectInfo[];
  tasks: readonly Task[];
  notes: readonly SubjectNote[];
  events: readonly CalendarEvent[];
}

/** Subjects, homework and tests, notes from school and dates. What is still to come goes first, the nearest at the top. */
export function searchSchool({ subjects, tasks, notes, events }: SchoolThings, query: string, today: string, limit = 4): { subjects: SubjectInfo[]; tasks: SchoolHit[]; notes: SchoolHit[]; dates: SchoolHit[] } {
  const words = searchWords(query);
  if (words.length === 0) return { subjects: [], tasks: [], notes: [], dates: [] };
  const key = subjectKey(query);
  // "Mathe" also finds what is written down under "M".
  const fits = (subject: string, text: string) => (key !== '' && subjectKey(subject) === key) || words.every((w) => `${subject} ${text}`.toLocaleLowerCase().includes(w));
  const nearest = <T extends { day?: string }>(list: T[]): T[] => list.sort((a, b) => Number(a.day! < today) - Number(b.day! < today) || (a.day! < today ? b.day!.localeCompare(a.day!) : a.day!.localeCompare(b.day!))).slice(0, limit);
  const upTo = dayAfter(today, 370);
  return {
    subjects: subjects.filter((s) => s.key === key || words.every((w) => s.name.toLocaleLowerCase().includes(w))).slice(0, limit),
    tasks: nearest(tasks.filter((x) => fits(x.subject, x.text)).map((x) => ({
      href: x.kind === 'test' ? (x.study ? `#/homework/plan/${encodeURIComponent(x.id)}` : `#/calendar/${x.due}`) : '#/homework',
      title: x.text || x.subject,
      sub: x.text ? x.subject : '',
      day: x.due
    }))),
    notes: notes.filter((n) => fits(n.subject, n.text)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit).map((n) => ({ href: `#/subjects/${encodeURIComponent(subjectKey(n.subject))}`, title: n.text, sub: n.subject, day: n.date })),
    dates: nearest(events.filter((e) => words.every((w) => `${e.title} ${e.note ?? ''}`.toLocaleLowerCase().includes(w))).map((e) => {
      let day = e.date;
      // One that repeats is shown on its next day.
      if (e.repeat && day < today) for (let d = today; d <= upTo; d = dayAfter(d)) if (eventsOn([e], d).length > 0) { day = d; break; }
      return { href: `#/calendar/${day}`, title: e.title, sub: '', day };
    }))
  };
}

export interface SchoolApps {
  lessons: readonly Pick<SchoolLesson, 'subject' | 'teacher'>[];
  rooms: readonly SchoolCourse[];
  letters: readonly SchoolNews[];
}

/** What only the school's own apps know: who teaches what, the files in the course rooms, and letters. */
export function searchSchoolApps({ lessons, rooms, letters }: SchoolApps, query: string, limit = 4): { teachers: SchoolHit[]; files: SchoolHit[]; letters: SchoolHit[] } {
  const words = searchWords(query);
  if (words.length === 0) return { teachers: [], files: [], letters: [] };
  const has = (text: string) => { const lower = text.toLocaleLowerCase(); return words.filter((w) => lower.includes(w)).length; };
  const all = words.length;
  const teachers = new Map<string, SchoolHit>();
  for (const { subject, teacher } of lessons) {
    if (teacher && has(teacher) === all) teachers.set(`${teacher} ${subject}`, { href: `#/subjects/${encodeURIComponent(subjectKey(subject))}`, title: teacher, sub: subject });
  }
  // The name of the room may help to find a file, but alone it would list the whole room.
  const files = rooms.flatMap((c) => c.items.flatMap((x) => {
    const own = has(x.name);
    return own > 0 && has(`${c.name} ${x.section ?? ''} ${x.name}`) === all ? [{ own, hit: { href: x.link, title: x.name, sub: c.name, outside: true } }] : [];
  }));
  return {
    teachers: [...teachers.values()].slice(0, limit),
    files: files.sort((a, b) => b.own - a.own).slice(0, limit).map((x) => x.hit),
    letters: letters.filter((n) => has(`${n.title} ${n.from ?? ''} ${n.text}`) === all).slice(0, limit).map((n) => ({ href: '#/school', title: n.title, sub: n.from ?? '', day: n.day }))
  };
}

export interface TermHit {
  courseId: string;
  term: string;
  definition: string;
  /** The first lesson whose text uses the term, to open from the result. */
  lessonId?: string;
}

/**
 * Glossary terms whose name (or another spelling) contains the query, in either language. A term
 * that starts with the query ranks first, so "ohm" finds "Ohm" before "Ohmsches Gesetz".
 */
export function searchTerms(courses: readonly Course[], query: string, limit = 4, langOf: (courseId: string) => Lang = () => 'en'): TermHit[] {
  const q = query.trim().toLocaleLowerCase();
  if (q.length < 2) return [];
  const starts: TermHit[] = [];
  const contains: TermHit[] = [];
  const seen = new Set<string>();
  for (const course of courses) {
    const entries = courseGlossary(course);
    // The lesson to open is found by the term's spellings in every language.
    const everyWay = (entry: GlossaryEntry) => [entry.term, ...(entry.aliases ?? []), ...Object.values(entry.i18n ?? {}).flatMap((x) => [x.term ?? '', ...(x.aliases ?? [])])];
    const first = langOf(course.id);
    for (const entry of entries) {
      for (const lang of [first, ...LANGS.filter((l) => l !== first)]) {
        const [shown] = glossaryTerms([entry], lang);
        if (!shown) continue;
        const words = shown.words.map((w) => w.toLocaleLowerCase());
        const leading = words.some((w) => w.startsWith(q));
        if (!leading && !words.some((w) => w.includes(q))) continue;
        const key = `${course.id}:${shown.term.toLocaleLowerCase()}`;
        if (seen.has(key)) break;
        seen.add(key);
        (leading ? starts : contains).push({ courseId: course.id, term: shown.term, definition: plainText(shown.definition), lessonId: lessonUsing(course, everyWay(entry)) });
        break;
      }
    }
  }
  return [...starts.sort((a, b) => a.term.length - b.term.length), ...contains].slice(0, limit);
}

/** Whole words only, two letters or more: an alias like "G" must not match inside "Gesetz". */
export function lessonUsing(course: Course, words: readonly string[]): string | undefined {
  const pattern = termPattern(words.filter((w) => w.trim().length >= 2).map((w) => ({ words: [w.trim()], term: w, definition: '' })));
  if (!pattern) return undefined;
  for (const module of course.modules) {
    for (const lesson of module.lessons) {
      pattern.lastIndex = 0;
      if (pattern.test(lessonText(lesson))) return lesson.id;
    }
  }
  return undefined;
}

export interface CardHit {
  id: string;
  front: string;
  deck: string;
}

/** The learner's own cards with every word on them. Only the front is shown, so the answer stays hidden. */
export function searchOwnCards(cards: readonly { id: string; front: string; back: string; deck: string }[], query: string, limit = 4): CardHit[] {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const hits: CardHit[] = [];
  for (const card of cards) {
    if (hits.length >= limit) break;
    const text = `${card.front} ${card.back}`.toLocaleLowerCase();
    if (words.every((word) => text.includes(word))) hits.push({ id: card.id, front: plainText(card.front) || card.deck, deck: card.deck });
  }
  return hits;
}

export interface NoteHit {
  courseId: string;
  lessonId: string;
  title: string;
  snippet: string;
}

/** Notes and own explanations with every word in them. */
export function searchNotes(courses: readonly Course[], progress: Record<string, CourseProgress>, query: string, limit = 4): NoteHit[] {
  const words = searchWords(query);
  if (words.length === 0) return [];
  const hits: NoteHit[] = [];
  for (const course of courses) {
    const p = progress[course.id];
    if (!p) continue;
    for (const lesson of course.modules.flatMap((m) => m.lessons)) {
      const text = [p.notes?.[lesson.id], p.reflections?.[lesson.id]?.explain].filter(Boolean).join(' ').replace(/\s+/g, ' ');
      const lower = text.toLocaleLowerCase();
      if (!text || !words.every((word) => lower.includes(word))) continue;
      hits.push({ courseId: course.id, lessonId: lesson.id, title: lesson.title, snippet: snippetAround(text, lower.indexOf(words[0]!), words[0]!.length) });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}
