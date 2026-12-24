import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCards } from './ownCards.ts';
import { asksWords, decksForTest, topicSources } from './testWords.ts';

const deck = (name: string, front = 'the dog', back = 'der Hund') => addCards([], [{ front, back }], name).cards;

test('a vocabulary test is known by its subject or its name', () => {
  for (const [subject, text] of [['Englisch', 'Vokabeltest Unit 4'], ['E', 'Klausur'], ['Französisch', 'Leçon 3'], ['Deutsch', 'Wörter mit th'], ['', 'Vocabulary test']]) assert.ok(asksWords({ subject: subject!, text: text! }), `${subject} ${text}`);
  for (const [subject, text] of [['Mathematik', 'Funktionen'], ['ET', 'Reihenschaltung'], ['Politik', 'Europa']]) assert.ok(!asksWords({ subject: subject!, text: text! }), `${subject} ${text}`);
});

test('its decks: the one made for it first, then those that fit, and not another unit', () => {
  const cards = [...deck('Englisch Unit 3'), ...deck('Unit 4'), ...deck('Englisch: Vokabeltest Unit 4'), ...deck('Netzwerke')];
  assert.deepEqual(decksForTest({ subject: 'Englisch', text: 'Vokabeltest Unit 4' }, 'Englisch: Vokabeltest Unit 4', cards), ['Englisch: Vokabeltest Unit 4', 'Unit 4']);
  assert.deepEqual(decksForTest({ subject: 'Mathe', text: 'Brüche' }, 'Mathe: Brüche', cards), []);
});

test('a step of a vocabulary test leads to its words, a topic among several only to what fits it', () => {
  const cards = [...deck('Englisch: Vokabeltest Unit 4'), ...deck('Passive')];
  const names = (task: { subject: string; text: string; topics?: { id: string; name: string }[] }, topic: string) => topicSources(task as never, 'Englisch: Vokabeltest Unit 4', topic, { courses: [], cards }).map((s) => (s.kind === 'cards' ? `${s.deck} ${s.cards.length}` : s.kind));
  const test4 = { subject: 'Englisch', text: 'Vokabeltest Unit 4' };
  assert.deepEqual(names(test4, 'Unit 4'), ['Englisch: Vokabeltest Unit 4 1']);
  const two = { ...test4, text: 'Klausur', topics: [{ id: 'a', name: 'Passive' }, { id: 'b', name: 'Listening' }] };
  assert.deepEqual(names(two, 'Passive'), ['Passive 1']);
  assert.deepEqual(names(two, 'Listening'), []);
});
