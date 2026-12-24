// Each subject has its own colour, the same one on Home, in the calendar and on its page. The theme
// mixes it into its own paper (styles/school.css), so it fits in light and dark.

import { CATALOG_INFO } from '../../core/catalogEntries.ts';
import { readyOf } from '../../core/readyIndex.ts';
import { app } from '../../core/state.svelte.ts';
import { assignHues, deckSubject, usualHue } from '../../core/subjectColors.ts';
import { subjectKey } from '../../core/subjects.ts';
import { school } from '../../core/schoolStore.svelte.ts';
import { allSubjects } from './list.ts';

const hues = $derived(assignHues(allSubjects().map((s) => s.key), [...CATALOG_INFO, ...app.courses].map((c) => subjectKey(c.subject || c.title)), app.settings.subjectHues));

export const subjectHue = (name: string): number => hues.get(subjectKey(name)) ?? usualHue(subjectKey(name));
export const subjectColor = (name: string): string => `--subject: ${subjectHue(name)}`;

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

/** The subject a deck of cards is about, for its colour and its picture. */
export const subjectOfDeck = (deck: string): string => readyOf(deck)?.subject ?? deckSubject(deck, allSubjects());

/** What a deck's picture goes by. */
export const deckArt = (deck: string): { id: string; title: string; subject: string } => {
  const ready = readyOf(deck);
  return { id: ready ? `ready-${ready.id}` : '', title: deck, subject: subjectOfDeck(deck) };
};
