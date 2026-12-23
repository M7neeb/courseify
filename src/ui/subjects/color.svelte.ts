// Each subject has its own colour, the same one on Home, in the calendar and on its page. The theme
// mixes it into its own paper (styles/school.css), so it fits in light and dark.

import { CATALOG_INFO } from '../../core/catalogEntries.ts';
import { app } from '../../core/state.svelte.ts';
import { subjectKey } from '../../core/subjects.ts';
import { school } from '../../core/schoolStore.svelte.ts';
import { allSubjects } from './list.ts';

const HUES = [255, 145, 35, 325, 90, 200, 10, 120, 290, 62, 175, 345];

const slot = (key: string): number => {
  let h = 7;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % HUES.length;
};

const hues = $derived.by(() => {
  const out = new Map<string, number>();
  const taken = new Set<number>();
  for (const { key } of [...allSubjects()].sort((a, b) => (a.key < b.key ? -1 : 1))) {
    let i = slot(key);
    // Two subjects share a colour only when there are more of them than colours.
    if (taken.size < HUES.length) while (taken.has(i)) i = (i + 1) % HUES.length;
    taken.add(i);
    out.set(key, HUES[i]!);
  }
  // Courses have subjects of their own. Those stay apart from each other, and where there are more
  // than colours, the least used one is taken.
  const uses = HUES.map(() => 0);
  const courses = [...new Set([...CATALOG_INFO, ...app.courses].map((c) => subjectKey(c.subject || c.title)))];
  for (const key of courses) if (out.has(key)) uses[HUES.indexOf(out.get(key)!)]! += 1;
  for (const key of courses.filter((k) => !out.has(k))) {
    let i = slot(key);
    const least = Math.min(...uses);
    while (uses[i]! > least) i = (i + 1) % HUES.length;
    uses[i]! += 1;
    out.set(key, HUES[i]!);
  }
  return out;
});

export const subjectColor = (name: string): string => {
  const key = subjectKey(name);
  return `--subject: ${hues.get(key) ?? HUES[slot(key)]!}`;
};

const shorts = $derived(new Map(Object.values(school.state).flatMap((s) => s.data.lessons).flatMap((l) => (l.short ? [[subjectKey(l.subject), l.short] as const] : []))));

/** The school's short forms with the full name each stands for. */
export const schoolShorts = (): Map<string, string> => new Map(Object.values(school.state).flatMap((s) => s.data.lessons).flatMap((l) => (l.short ? [[l.short, l.subject] as const] : [])));

/** The usual short forms where the school app has none. */
const USUAL: Record<string, string> = { datenbanken: 'DB', softwareentwicklung: 'SE', betriebssysteme: 'BS', programmieren: 'PR', hardware: 'HW', elektrotechnik: 'ET', informationstechnik: 'IT', schach: 'SC', chess: 'CH', netzwerke: 'NW', 'it-sicherheit': 'ITS', 'it-systeme': 'IT' };

/** What fits into a narrow column: the school's short form, or one made from the name. */
export function shortSubject(name: string, short?: string): string {
  const known = short || shorts.get(subjectKey(name));
  if (known) return known;
  const usual = USUAL[name.toLocaleLowerCase('de')];
  if (usual) return usual;
  if (name.length <= 6) return name;
  const words = name.split(/[\s/-]+/).filter(Boolean);
  if (words.length > 1) return words.map((w) => (/^\d+$/.test(w) ? w : w[0]!.toLocaleUpperCase())).join('').slice(0, 5);
  return name.slice(0, 3);
}
