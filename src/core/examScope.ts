// What a test could be about, pieced together from everything the app knows: what the teacher said, the course
// room, homework, lessons, notes and the learner's own notebook. Every topic says where it comes from.

import { dayAfter } from './homework.ts';
import type { SchoolCourse, SchoolLesson, SchoolNews } from './school/types.ts';
import { soundsLikeTest } from './school/text.ts';
import type { Sheet } from './sheets.ts';
import { subjectIn, subjectKey } from './subjects.ts';
import { topicsIn } from './topicPlan.ts';
import type { NotePage, SubjectNote, Task } from './types.ts';

export type ClueFrom = 'test' | 'note' | 'news' | 'room' | 'homework' | 'lesson' | 'page' | 'sheet' | 'course';

export interface Clue {
  from: ClueFrom;
  /** As it was written there. */
  text: string;
  day?: string;
  /** A place in the app ("#/…") or in the school's app. */
  link?: string;
}

export interface ScopeTopic {
  name: string;
  /** Announced; more than one sign for it; one sign. */
  sure: 'said' | 'likely' | 'maybe';
  /** It was already in the test before this one. */
  before: boolean;
  /** Somebody said that it is not in it. */
  not: boolean;
  /** In the course room it comes after what the last test was about. */
  later: boolean;
  clues: Clue[];
}

export interface ScopeInput {
  test: Pick<Task, 'id' | 'subject' | 'text' | 'due' | 'detail'>;
  tasks: readonly Task[];
  notes: readonly SubjectNote[];
  news: readonly SchoolNews[];
  rooms: readonly SchoolCourse[];
  lessons: readonly SchoolLesson[];
  pages: readonly NotePage[];
  sheets: readonly Sheet[];
  courses: readonly { id: string; title: string; units: readonly { id: string; title: string }[] }[];
}

export interface Scope {
  topics: ScopeTopic[];
  /** The worksheets that count for it, by their id. */
  sheets: string[];
  /** The test before this one; what is older was asked there. */
  last?: { day: string; text: string };
  /** How much was looked through, by where it is. */
  read: { from: Exclude<ClueFrom, 'test' | 'course'>; n: number }[];
}

/** Without an earlier test to start from, this far back. */
const BACK = 84;
/** So many headings of one worksheet become topics of their own; a long script has far more. */
const HEADS = 8;
/** A word this often in a worksheet is what it is about. */
const OFTEN = 3;
const MOST = 24;

// ---------- from a file name or a homework to a topic ----------

const ENDING = /\.(pdf|docx?|pptx?|xlsx?|od[tps]|zip|png|jpe?g|mp[34]|html?|txt)\b/gi;
/** Dates, page and exercise numbers. */
const NUMBERS = /\b\d{1,2}\.?\s?(jan|feb|mär|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)\p{L}*\.?(\s?\d{4})?|\b\d{1,2}\.\s?\d{1,2}\.(\s?\d{2,4})?|\b\d{4}-\d{2}-\d{2}\b|\b(s|seiten?|p|pages?|nr|no|aufgaben?|exercises?|übung(en)?|kw|teil|part|v)\.?\s?\d+[a-z]?(\s?(-|–|bis|to|,|und|and|\+)\s?(\d+[a-z]?|[a-z](?![\p{L}])))*(?![\p{L}])/giu;
/** Words that say what kind of thing it is, or what to do with it, not what it is about. */
const KIND = new Set(
  ('ab abs arbeitsblatt arbeitsblätter übungsblatt übungsblätter blatt aufgabenblatt infoblatt merkblatt aufgabe aufgaben übung übungen lösung lösungen musterlösung hausaufgabe hausaufgaben ha skript präsentation folien handout protokoll messprotokoll tafelbild mitschrift zusammenfassung ' +
    'buch lehrbuch heft seite seiten material materialien datei dokument vorlage kopie neu final version video film link quiz test klausur klassenarbeit probeklausur prüfung thema themen vertretung vertretungsaufgabe eva entfall raum ' +
    'worksheet worksheets sheet exercise exercises solution solutions homework slides script presentation summary notes page pages book file document copy new exam topic topics task tasks ' +
    'lesen lies bearbeiten bearbeite machen mache fertig fertigmachen fertigstellen beenden lernen lerne schreiben schreibe ausfüllen abgeben hochladen vorbereiten wiederholen lösen rechnen ansehen anschauen heute bitte ' +
    'read do finish complete learn write fill submit upload prepare repeat solve watch today please ' +
    'montag dienstag mittwoch donnerstag freitag samstag sonntag monday tuesday wednesday thursday friday saturday sunday woche nächste week next stunde halbjahr schuljahr quartal semester klausurvorbereitung prüfungsvorbereitung links linksammlung hilfsmittel hefte hausaufgabenheft referat vortrag hause alles everything all nur only').split(' ')
);
const LINK = new Set('zu zum zur über von vom für mit im in am an auf aus bei bis und oder sowie der die das den dem des ein eine einen einer the a an of on for to about with and or from by'.split(' '));
/** Where a room keeps what is not about the lessons. */
const AROUND_IT = /^(allgemein(es)?|general|start|willkommen.*|welcome.*|organisatorisches|organisation|ank[üu]ndigungen|announcements|forum|sonstiges|other)$/i;
/** Section names that only count. */
const PLAIN = /^((thema|topic|woche|week|abschnitt|section)\s*\d+|\d.*\d)$/i;
const HEAD = /^\s*((?:thema|topic|woche|week|abschnitt|section|kapitel|chapter|einheit|block|modul|module|lernfeld|lf)(?:\s*\d+\s*[:.)–-]?\s*|\s*[:–-]\s*)|\d+(?:\.\d+)*[.)]?\s*[:–-]?\s*)(?=\p{L})/iu;
/** What a number belongs to: "Unit 4" is a topic, "4" is not. */
const COUNTED = /^(unit|lektion|lesson|kapitel|chapter|lernfeld|lf|modul|module)$/i;

/** What a title is about, or nothing when it only says what kind of thing it is: "AB_03_Kondensator.pdf" is "Kondensator". */
export function topicOf(title: string, most = 6): string | null {
  const text = title.normalize('NFC').replace(ENDING, ' ').replace(/_/g, ' ').replace(NUMBERS, ' ').replace(HEAD, '').replace(/[()[\]"„“”:;!?]/g, ' ').replace(/\s[–-]\s/g, ' ');
  // A whole sentence is no title, even when little of it is left.
  if ((text.match(/\p{L}{2,}/gu) ?? []).length > most + 4) return null;
  let words = text.split(/\s+/).filter((w, i, all) => (/\p{L}/u.test(w) || (/^\d+$/.test(w) && COUNTED.test(all[i - 1] ?? ''))) && !KIND.has(w.toLocaleLowerCase('de').replace(/[.,]+$/, '')));
  words = words.map((w) => w.replace(/[.,]+$/, ''));
  while (words.length > 0 && LINK.has(words[0]!.toLocaleLowerCase('de'))) words = words.slice(1);
  while (words.length > 0 && LINK.has(words.at(-1)!.toLocaleLowerCase('de'))) words = words.slice(0, -1);
  if (words.length === 0 || words.length > most) return null;
  // "a", "3b" and the like are what is left of a number.
  if (!words.some((w) => w.length >= 4 || /^\p{Lu}\p{L}{2}$/u.test(w) || /^[\p{Lu}\d]{2,}$/u.test(w) || /\p{L}+\d$/u.test(w))) return null;
  const name = words.join(' ');
  return name.length > 80 ? null : name[0]!.toLocaleUpperCase('de') + name.slice(1);
}

export const sectionTopic = (section: string | undefined): string | null => {
  const name = (section ?? '').trim();
  return name.length < 3 || AROUND_IT.test(name) || PLAIN.test(name) ? null : topicOf(name, 10);
};

// ---------- what a teacher said ----------

const TEST = '(?:klausur|klassenarbeit|kursarbeit|arbeit|prüfung|ka|(?:vokabel)?test|exam)';
const LISTED = new RegExp(`(?:(?:^|[\\s(])(?:them(?:a|en)(?:\\s+(?:sind|ist|der\\s+${TEST}))?|(?:klausur|test|prüfungs)?themen|inhalte?|stoff|lernstoff|topics?(?:\\s+are)?|content|(?:kommt|kommen)\\s+dran|drankommen)\\s*:|\\bthem(?:a|en)\\s+(?:ist|sind)\\s|\\b${TEST}\\b[^:!?]{0,40}:)\\s*([^!?]+)`, 'i');
/** "eine Klausur über elektrische Felder", "a test on fractions" */
const ABOUT = new RegExp(`\\b${TEST}\\b[^:!?]{0,30}?\\s(?:über|zu|zum|zur|about|on)\\s+(.+)`, 'i');
const BETWEEN = /\b(?:kommt|kommen)\s+(.+?)\s+dran\b/i;
const ASKED = /(?:dran\s+(?:ist|sind)|geht\s+(?:es\s+)?(?:um|über)|geht'?s\s+(?:um|über)|handelt\s+von|behandelt|umfasst|lernt|lernen|relevant\s+(?:ist|sind)|covers?|will\s+be\s+(?:about|on)|is\s+(?:about|on)|learn|revise)\s+(.+)/i;
/** Words between "kommt" and "dran" that name nothing. */
const FILL = /\b(?:sicher|bestimmt|definitiv|wahrscheinlich|vielleicht|auf jeden fall|auch|noch|nur|nicht|wohl|eventuell|vermutlich)\b/gi;
/** The other way round: "Kirchhoff kommt sicher dran". */
const FIRST = /^(?:.*?\b(?:sagte?|gesagt|meinte?|said|says)\b[\s,:]*(?:dass\s+|that\s+)?)?(.+?)\s+(?:(?:kommt|kommen|ist|sind|is|are|will be)\s+(?:\S+\s+){0,2}(?:dran|relevant|on the (?:test|exam))|drankommt|drankommen)/i;
/** "Drehstrom kommt nicht dran", "aber Drehstrom nicht". */
const NOT = /(?:^|[,;]\s*|\b(?:aber|but|dass|that)\s+)(?:(?:aber|but)\s+)?([^,;]+?)\s+(?:(?:kommt|kommen|ist|sind|is|are|will be)\s+)?(?:nicht|not)(?:\s+(?:dran|drankommt|relevant|on the (?:test|exam)|on it))?(?=\s*(?:[.,;!]|$))/gi;
/** "keine Kondensatoren", "alles außer Drehstrom" */
const WITHOUT = /(?:^|[\s,;])(?:kein(?:e|en)?|außer|ohne|except(?:\s+for)?|without|no)\s+([^.,;!]+)/gi;
/** Things to bring and where to be: about the test, but nothing to learn. */
const AROUND = /(mitbringen|bringt|bring\b|taschenrechner|formelsammlung|wörterbuch|calculator|dictionary|\braum\b|\broom\b|\buhr\b|minuten|minutes|spicker|cheat|verschoben|verlegt|postponed|entfällt|entfall|fällt aus|nachschreib|vertret|raumwechsel|raumänderung|\bherrn?\b|\bfrau\b|\bmrs?\b|\bms\b|krank|\bill\b|selbstständig|\beuro\b|abgeben|einsammeln|moodle|teams\b|iserv|untis|logineo)/i;

/** What a remark in the timetable or a line written after a lesson is about: not who stands in, or where it is. */
export const lessonTopic = (text: string, most = 6): string | null => {
  // "Erörterung: erst das schwächste Argument" is about the first word.
  const head = /^([^:,.!?\n]{3,40}):\s/.exec(text)?.[1];
  const about = (x: string) => (AROUND.test(x) || soundsLikeTest(x) ? null : topicOf(x, most));
  return (head && about(head)) || about(text);
};

const tidyTopic = (x: string): string | null => {
  const clean = x.replace(/\b(kommen|kommt|dran|vor|an die reihe|sein|werden|wird|auch|noch|vielleicht|wahrscheinlich|nicht vergessen)\b/gi, ' ').replace(/\s+/g, ' ');
  return AROUND.test(clean) ? null : topicOf(clean, 6);
};

const sentences = (text: string): string[] => text.split(/(?<=[^\d\s]{2}[.!?])\s+|\n+(?=[^\n]*\b(?:nicht|not)\b)/);

/** What is left out of a test, going by the same texts. */
export const notIn = (text: string): string[] => sentences(text).flatMap((line) => [...line.matchAll(NOT), ...line.matchAll(WITHOUT)].flatMap((m) => topicsIn(m[1]!)).flatMap((x) => tidyTopic(x) ?? []));

/** "Kapitel 3 und 4" is "Kapitel 3, Kapitel 4". */
const numbered = (text: string): string => text.replace(/\b(unit|units|lektion|kapitel|chapters?|lernfeld)\s+(\d+)\s*(?:und|and|,|\+|&|-|–|bis|to)\s*(\d+)/gi, (_, word: string, a: string, b: string) => `${word} ${a}, ${word} ${b}`);

/** The topics in a message, a note or an announcement. Nothing when it speaks of something else. */
export function saidIn(text: string): string[] {
  const out: string[] = [];
  for (const whole of sentences(text)) {
    const line = numbered(whole.replace(NOT, '').replace(WITHOUT, ''));
    const between = BETWEEN.exec(line)?.[1]?.replace(FILL, '').trim();
    const part = LISTED.exec(line)?.[1] ?? (between || FIRST.exec(line)?.[1]) ?? ASKED.exec(line)?.[1] ?? ABOUT.exec(line)?.[1];
    if (part) out.push(...topicsIn(part).flatMap((x) => tidyTopic(x) ?? []));
  }
  return [...new Set(out)];
}

/** A list somebody pasted or typed: one topic a line, or with commas. */
export function pastedTopics(text: string): string[] {
  const lines = text.split(/\n+/).map((x) => x.replace(/^\s*(?:[-–•*▪◦]|\d+[.)]|[a-z]\))\s*/i, '').trim()).filter(Boolean);
  const said = saidIn(text.replace(/\n+/g, ' '));
  const parts = lines.length > 1 ? lines.filter((x) => !/:\s*$/.test(x)).flatMap((x) => (x.split(',').length > 2 ? topicsIn(x) : [x])) : said.length > 0 ? said : topicsIn(text);
  return [...new Set(parts.map((x) => x.replace(/[.;,]+$/, '').trim().slice(0, 120)).filter((x) => x.length > 1))].slice(0, 40);
}

/** What one does with a topic in a goal, not what it is. */
const DOING = /\b(berechnen|erklären|bestimmen|beschreiben|anwenden|nennen|zeichnen|unterscheiden|ermitteln|darstellen|interpretieren|aufstellen|erläutern|begründen|wiedergeben|umformen|ablesen|benennen|skizzieren|deuten|vergleichen|einsetzen|nutzen|verwenden|durchführen|analysieren|umrechnen|messen|zuordnen|bilden|wie man|was|calculate|explain|describe|apply|name|draw|compare|determine|use|how to|what)\b/gi;
export const goalTopic = (goal: string): string | null => topicOf(goal.split(/,\s+(?:indem|ohne|wenn|sodass|damit|by|without)\b/)[0]!.replace(/\([^)]*\)/g, ' ').replace(DOING, ' ').replace(/\s+/g, ' ').trim(), 6);

// ---------- the same thing under two names ----------

const stems = (name: string): string[] => (name.toLocaleLowerCase('de').match(/[\p{L}\d]+-?/gu) ?? []).filter((w) => !LINK.has(w) && !KIND.has(w) && (w.length > 3 || /\d/.test(w) || name.includes(w.toLocaleUpperCase('de'))));

/** "Kondensator" and "Kondensatoren", not "Spannung" and "Spannungsteiler". */
function sameWord(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  // "Reihen-" in "Reihen- und Parallelschaltung" stands for the whole word.
  if (short.endsWith('-')) return long.startsWith(short.slice(0, -1));
  if (long.endsWith('-')) return short.startsWith(long.slice(0, -1));
  let n = 0;
  while (n < short.length && short[n] === long[n]) n += 1;
  return short === long || (n >= 5 && short.length - n <= 2 && long.length - n <= 3);
}

export function sameTopic(a: string, b: string): boolean {
  const [x, y] = [stems(a), stems(b)];
  if (x.length === 0 || y.length === 0) return a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');
  const [few, many] = x.length <= y.length ? [x, y] : [y, x];
  const hits = few.filter((w) => many.some((v) => sameWord(w, v))).length;
  return hits === few.length || hits * 2 > many.length;
}

/** The same, and neither says more than the other: not "Kondensator" and "Ladekurve eines Kondensators". */
export const alike = (a: string, b: string): boolean => stems(a).length === stems(b).length && sameTopic(a, b);

/** How often a topic comes up in a text: as often as the rarest of its words. */
function counter(text: string): (name: string) => number {
  const words = new Map<string, Map<string, number>>();
  for (const w of text.toLocaleLowerCase('de').match(/[\p{L}\d]{2,}/gu) ?? []) {
    const start = w.slice(0, 4);
    const there = words.get(start) ?? new Map<string, number>();
    there.set(w, (there.get(w) ?? 0) + 1);
    words.set(start, there);
  }
  return (name) => {
    const wanted = stems(name);
    return wanted.length === 0 ? 0 : Math.min(...wanted.map((s) => [...(words.get(s.slice(0, 4)) ?? [])].reduce((n, [w, k]) => (sameWord(s, w) ? n + k : n), 0)));
  };
}

// ---------- putting it together ----------

interface Found {
  name: string;
  clues: Clue[];
  said: boolean;
  /** Different places that speak for it, and how strongly. */
  score: Map<string, number>;
  /** Where in the course room it is. */
  at?: number;
}

export function testScope({ test, tasks, notes, news, rooms, lessons, pages, sheets, courses }: ScopeInput): Scope {
  const key = subjectKey(test.subject);
  const info = [{ key, name: test.subject }];
  const same = (subject: string) => key !== '' && (subjectKey(subject) === key || subjectIn(subject, info) !== '');

  const earlier = tasks.filter((x) => x.kind === 'test' && x.id !== test.id && same(x.subject) && x.due < test.due).sort((a, b) => b.due.localeCompare(a.due))[0];
  const since = earlier && earlier.due >= dayAfter(test.due, -200) ? earlier.due : dayAfter(test.due, -BACK);
  const fresh = (day: string) => day > since && day <= test.due;
  const lastTopics = earlier ? [...(earlier.topics ?? []).map((x) => x.name), ...topicsIn(earlier.text).flatMap((x) => topicOf(x) ?? [])] : [];

  const found: Found[] = [];
  const out: { name: string; clue: Clue }[] = [];
  const add = (name: string, clue: Clue, how: { said?: boolean; weight?: number; at?: number; attach?: boolean; exact?: boolean } = {}): boolean => {
    let one = found.find((f) => alike(f.name, name)) ?? (how.exact ? undefined : found.find((f) => sameTopic(f.name, name)));
    if (!one) {
      if (how.attach) return false;
      one = { name, clues: [], said: false, score: new Map() };
      found.push(one);
    }
    if (!one.clues.some((c) => c.from === clue.from && c.text === clue.text)) one.clues.push(clue);
    one.said ||= how.said === true;
    one.score.set(clue.from, (one.score.get(clue.from) ?? 0) + (how.weight ?? 1));
    if (how.at !== undefined) one.at = Math.max(one.at ?? -1, how.at);
    return true;
  };

  // The test itself, then whoever spoke about it.
  const named = topicsIn(numbered(test.text)).flatMap((x) => (subjectKey(x) === key || soundsLikeTest(x) ? [] : (topicOf(x, 8) ?? [])));
  for (const name of named) add(name, { from: 'test', text: test.text }, { said: true });
  for (const name of saidIn(test.detail ?? '')) add(name, { from: 'test', text: test.detail! }, { said: true });
  const mine = notes.filter((n) => n.test === test.id || (same(n.subject) && fresh(n.date)));
  for (const n of mine) {
    const clue: Clue = { from: 'note', text: n.text, day: n.date };
    const about = n.test === test.id || soundsLikeTest(n.text) || /\bdran(kommt|kommen)?\b/i.test(n.text);
    const said = saidIn(n.text);
    if (about || said.length > 0 || /\bdran\b/i.test(n.text)) out.push(...notIn(n.text).map((name) => ({ name, clue })));
    const listed = said.length > 0 ? said : numbered(n.text.replace(NOT, '').replace(WITHOUT, '')).split(/\n/).flatMap((line) => topicsIn(line)).flatMap((x) => (AROUND.test(x) || soundsLikeTest(x) ? [] : (topicOf(x, 4) ?? [])));
    const head = said.length === 0 && /^[^:,.!?\n]{3,40}:\s/.test(n.text) ? lessonTopic(n.text) : null;
    if (head) add(head, clue, { said: about });
    // In a longer sentence without a list there is nothing to go by.
    else if (said.length > 0 || n.text.split(/\s+/).length <= 14) for (const name of listed) add(name, clue, { said: about });
  }
  const letters = news.filter((n) => fresh(n.day) && soundsLikeTest(`${n.title} ${n.text}`) && same(`${n.title} ${n.text}`));
  for (const n of letters) {
    const clue: Clue = { from: 'news', text: n.title, day: n.day, ...(n.link ? { link: n.link } : {}) };
    out.push(...notIn(n.text).map((name) => ({ name, clue })));
    for (const name of saidIn(`${n.title}. ${n.text}`)) add(name, clue, { said: true });
  }

  // The course room: its sections are the topics, its files speak for them.
  const myRooms = rooms.filter((r) => same(r.name));
  const items = myRooms.flatMap((r) => r.items);
  const sections = [...new Set(items.map((x) => x.section ?? ''))];
  for (const item of items) {
    const clue: Clue = { from: 'room', text: item.name, link: item.link };
    const section = sectionTopic(item.section);
    const at = sections.indexOf(item.section ?? '');
    const own = topicOf(item.name);
    if (section) {
      add(section, clue, { weight: 0, at });
      // A file in a section about something wider can still be about a topic of its own that was named elsewhere.
      if (own && !sameTopic(section, own)) add(own, clue, { weight: 0, attach: true });
    } else if (own && item.kind !== 'page' && !AROUND_IT.test((item.section ?? '').trim())) add(own, clue, { weight: 0 });
  }

  const work = tasks.filter((x) => x.kind === 'homework' && same(x.subject) && fresh(x.due));
  for (const x of work) {
    const name = topicOf(x.text);
    if (name) add(name, { from: 'homework', text: x.text, day: x.due, ...(x.link ? { link: x.link } : {}) });
  }
  const taught = lessons.filter((l) => l.state !== 'cancelled' && l.note && same(l.subject) && fresh(l.day));
  for (const l of taught) {
    const name = lessonTopic(l.note!);
    if (name) add(name, { from: 'lesson', text: l.note!, day: l.day });
  }
  const written = pages.filter((p) => p.test === test.id || (same(p.subject) && fresh(p.changedAt.slice(0, 10))));
  for (const p of written) {
    const clue = (text: string): Clue => ({ from: 'page', text, day: p.changedAt.slice(0, 10), link: `#/notebook/${encodeURIComponent(subjectKey(p.subject))}/${encodeURIComponent(p.id)}` });
    const title = subjectKey(p.title) === key || soundsLikeTest(p.title) ? null : topicOf(p.title);
    if (title) add(title, clue(p.title), { weight: p.test === test.id ? 2 : 1 });
    for (const b of p.blocks) {
      const head = b.kind === 'h' ? topicOf(b.text) : null;
      if (head) add(head, clue(p.title || b.text), { attach: title !== null, weight: p.test === test.id ? 2 : 1 });
    }
  }
  // One that was picked for another test belongs there, as long as there is such a test.
  const read = sheets.filter((s) => s.test === test.id || (same(s.subject) && fresh(s.day) && !tasks.some((x) => x.id === s.test)));
  for (const s of read) {
    const picked = s.test === test.id;
    const clue: Clue = { from: 'sheet', text: s.name };
    const title = topicOf(s.name.replace(/\s*\(\d+\)/, ''));
    const heads = s.heads.flatMap((h) => (subjectKey(h) === key || soundsLikeTest(h) ? [] : (topicOf(h) ?? [])));
    if (title) add(title, clue, { weight: picked ? 2 : 1 });
    heads.forEach((name, i) => add(name, clue, { weight: picked ? 2 : 1, attach: i >= HEADS, exact: true }));
    for (const goal of s.goals) {
      const name = goalTopic(goal);
      if (name) add(name, { from: 'sheet', text: `${s.name}: ${goal}` }, { weight: 2, exact: true });
    }
  }
  // A worksheet also speaks for what it goes on about, whatever its headings are.
  const inSheets = read.map((s) => ({ s, count: counter(s.text) }));
  for (const f of found) for (const { s, count } of inSheets) if (count(f.name) >= OFTEN) add(f.name, { from: 'sheet', text: s.name });
  for (const c of courses) for (const u of c.units) add(u.title, { from: 'course', text: `${c.title}: ${u.title}`, link: `#/course/${encodeURIComponent(c.id)}` }, { attach: true, weight: 0 });

  // Sections after the ones the last test was about are what came since.
  const asked = Math.max(-1, ...found.filter((f) => lastTopics.some((x) => sameTopic(x, f.name))).map((f) => f.at ?? -1));
  const topics = found.map((f): ScopeTopic & { score: number } => {
    const against = out.filter((x) => sameTopic(x.name, f.name)).map((x) => x.clue);
    const not = against.length > 0;
    const before = !f.said && lastTopics.some((x) => sameTopic(x, f.name));
    const inRoom = f.clues.some((c) => c.from === 'room');
    const later = asked >= 0 && (f.at ?? -1) > asked;
    const score = [...f.score.values()].reduce((n, x) => n + Math.min(x, 2), 0) + (inRoom ? 1 : 0) + (later ? 1 : 0);
    return { name: f.name, sure: not ? 'maybe' : f.said ? 'said' : score >= 2 && !before ? 'likely' : 'maybe', before, not, later, clues: [...against.filter((c) => !f.clues.includes(c)), ...f.clues], score };
  });
  const rank = { said: 0, likely: 1, maybe: 2 };
  topics.sort((a, b) => Number(a.not) - Number(b.not) || rank[a.sure] - rank[b.sure] || Number(a.before) - Number(b.before) || b.score - a.score);

  const counts = { room: items.length, homework: work.length, note: mine.length, news: letters.length, lesson: taught.length, page: written.length, sheet: read.length };
  return {
    topics: topics.slice(0, MOST).map(({ score: _, ...x }) => x),
    sheets: read.map((s) => s.id),
    ...(earlier ? { last: { day: earlier.due, text: earlier.text } } : {}),
    read: (Object.keys(counts) as (keyof typeof counts)[]).filter((k) => counts[k] > 0).map((from) => ({ from, n: counts[from] }))
  };
}
