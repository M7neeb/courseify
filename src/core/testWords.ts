// The words a vocabulary test asks for: the decks that go with it, and whether it is one at all.

import { sourcesFor, type Source } from './practiceTest.ts';
import type { Course, OwnCard, Task } from './types.ts';

const LANGUAGE = /englis|^e$|^en$|franz|french|^f$|span|latein|latin|itali|t[üu]rk|niederl|dutch|russ|poln|polish|arab|urdu|chines|japan|portug/i;
const WORDS = /vokabel|vocab|\bw[öo]rter|\bwords?\b|\bunit\b/i;

/** It says so itself that it is about words. */
export const saysWords = (text: string): boolean => WORDS.test(text);

/** Its subject is a language, or it says so itself. */
export const asksWords = (task: Pick<Task, 'subject' | 'text'>): boolean => WORDS.test(task.text) || LANGUAGE.test(task.subject.trim());

/** Decks for a test: the one made for it, then those that fit by name. */
export function decksForTest(task: Pick<Task, 'subject' | 'text' | 'topics'>, own: string, cards: readonly OwnCard[]): string[] {
  // "Vocabulary test" is what it is, not what it is about.
  const name = task.text.replace(/\b(vokabeltest|vokabeln?|vocabulary|vocab|test|klausur|klassenarbeit)\b/gi, ' ').trim();
  const found = [name || task.text, ...(task.topics ?? []).map((x) => x.name)].filter(Boolean).flatMap((x) => sourcesFor({ name: x }, task.subject, { courses: [], cards }).flatMap((s) => (s.kind === 'cards' ? [s.deck] : [])));
  return [...new Set([...(cards.some((c) => c.deck === own) ? [own] : []), ...found])];
}

/** What Courseify has on a topic of a test. A vocabulary test starts with its words, however the deck is called. */
export function topicSources(task: Pick<Task, 'subject' | 'text' | 'topics'>, own: string, topic: string, shelf: { courses: readonly Course[]; cards: readonly OwnCard[] }): Source[] {
  const found = sourcesFor({ name: topic }, task.subject, shelf);
  const one = (task.topics ?? []).length < 2;
  const decks = asksWords(task) && one ? decksForTest(task, own, shelf.cards) : [];
  return [...decks.map((deck): Source => ({ kind: 'cards', deck, cards: shelf.cards.filter((c) => c.deck === deck) })), ...found.filter((s) => s.kind !== 'cards' || !decks.includes(s.deck))];
}
