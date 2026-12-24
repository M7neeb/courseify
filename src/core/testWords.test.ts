import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCards } from './ownCards.ts';
import { asksWords, decksForTest } from './testWords.ts';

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
