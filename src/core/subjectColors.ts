// Which colour a subject has. The common ones have a fixed colour, close to what people use for their
// folders, so a new subject never changes the others. Any of them can be changed by hand.

import { mainSubject, subjectIn, subjectKey, type SubjectInfo } from './subjects.ts';

/** The colours to choose from, as hues, in the order of a rainbow. */
export const HUES = [10, 35, 62, 90, 120, 145, 175, 200, 255, 290, 325, 345] as const;

/** Earlier ones keep their colour when two want the same. The names are those of subjectKey(). */
const FIXED: readonly (readonly [number, ...string[]])[] = [
  [255, 'mathematik'],
  [10, 'deutsch'],
  [90, 'englisch'],
  [62, 'elektrotechnik', 'et', 'electronics'],
  [120, 'datenbanken', 'db'],
  [35, 'wirtschaft', 'wirtschafts- und sozialkunde', 'business'],
  [175, 'netzwerke'],
  [290, 'softwareentwicklung', 'se', 'programmieren'],
  [200, 'it-systeme', 'informationstechnik', 'informatik', 'it', 'computing', 'hardware'],
  [145, 'sport'],
  [345, 'politik'],
  [325, 'religion', 'ethik'],
  [175, 'physik'],
  [35, 'chemie'],
  [145, 'biologie'],
  [62, 'geschichte'],
  [120, 'erdkunde'],
  [290, 'französisch'],
  [62, 'spanisch'],
  [345, 'latein'],
  [325, 'kunst'],
  [290, 'musik'],
  [200, 'philosophie'],
  [345, 'betriebssysteme'],
  [325, 'it-sicherheit'],
  [145, 'chess', 'schach']
];
const fixed = new Map(FIXED.flatMap(([hue, ...names]) => names.map((name) => [name, hue] as const)));
const rank = new Map(FIXED.flatMap(([, ...names], i) => names.map((name) => [name, i] as const)));

/** A colour for a name nobody thought of. The same name always gets the same one. */
function hashed(key: string): number {
  let h = 7;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}
export const usualHue = (key: string): number => fixed.get(key) ?? fixed.get(mainSubject(key)) ?? hashed(key);

/**
 * The colours of the learner's subjects, each its own while there are enough, and those of course
 * subjects next to them, which may share one.
 */
export function assignHues(subjects: readonly string[], courses: readonly string[], own: Readonly<Record<string, number>> = {}): Map<string, number> {
  const out = new Map<string, number>();
  const taken = new Set<number>();
  for (const key of subjects) {
    if (own[key] === undefined) continue;
    out.set(key, own[key]);
    taken.add(own[key]);
  }
  const place = (key: string) => rank.get(key) ?? rank.get(mainSubject(key)) ?? FIXED.length;
  const rest = [...new Set(subjects)].filter((k) => !out.has(k)).sort((a, b) => place(a) - place(b) || (a < b ? -1 : 1));
  for (const key of rest) {
    let i = HUES.indexOf(usualHue(key) as (typeof HUES)[number]);
    // Five steps on is far enough around the rainbow to look different, and visits every colour.
    if (taken.size < HUES.length) while (taken.has(HUES[i]!)) i = (i + 5) % HUES.length;
    taken.add(HUES[i]!);
    out.set(key, HUES[i]!);
  }
  for (const key of courses) if (!out.has(key)) out.set(key, own[key] ?? usualHue(key));
  return out;
}

/** The subject a deck is about ("Englisch Unit 4"), or its own name when it names none. */
export function deckSubject(deck: string, subjects: readonly SubjectInfo[]): string {
  // "Englisch: Wirtschaft" is English.
  const head = deck.includes(':') ? deck.split(':')[0]!.trim() : '';
  if (head && (subjects.some((s) => s.key === subjectKey(head)) || fixed.has(subjectKey(head)))) return head;
  const common = FIXED.flatMap(([, ...names]) => names).filter((n) => n.length > 3).map((n) => ({ key: subjectKey(n), name: n }));
  return subjectIn(deck, [...subjects, ...common]) || deck;
}

export function normalizeSubjectHues(raw: unknown): Record<string, number> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([key, hue]) => key.length > 0 && key.length <= 80 && (HUES as readonly unknown[]).includes(hue)).slice(0, 100)) as Record<string, number>;
}
