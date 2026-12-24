import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motifOf } from '../ui/courses/art.ts';
import { canTest, canWrite, questionFor, buildDeckTest } from './deckLearn.ts';
import { addCards, compareTyped, mergeOwnCards, readOwnCards } from './ownCards.ts';
import { readyDeck } from './readyDecks.ts';
import { READY, readyOf } from './readyIndex.ts';
import { deckSubject } from './subjectColors.ts';
import { subjectKey } from './subjects.ts';
import { formatHash, parseHash } from './router.ts';

const NOW = new Date('2026-12-24T10:00:00Z');
const plain = (s: string) => s.replace(/\([^)]*\)/g, '').trim().toLocaleLowerCase();
const cardsOf = (id: string) => {
  const deck = readyDeck(id)!;
  return addCards([], deck.cards.map((c) => ({ ...c, ...(deck.oneWay ? { oneWay: true as const } : {}) })), id, NOW).added;
};

test('every deck in the list has its cards, whole and none twice', () => {
  assert.equal(new Set(READY.map((r) => r.id)).size, READY.length);
  for (const r of READY) {
    const deck = readyDeck(r.id)!;
    assert.equal(deck.cards.length, r.n, `${r.id} has ${deck.cards.length} cards`);
    for (const c of deck.cards) {
      assert.ok(c.front && c.back && !`${c.front}${c.back}`.includes('|'), `${r.id}: ${c.front} | ${c.back}`);
      assert.equal(c.front, c.front.trim());
      assert.equal(c.back, c.back.trim());
    }
    assert.equal(cardsOf(r.id).length, r.n, `${r.id}: the same card twice`);
    assert.equal(new Set(deck.cards.map((c) => plain(c.front))).size, r.n, `${r.id}: a front twice`);
    // Its own picture, not the plain book that stands for anything unknown.
    if (r.id !== 'devices') assert.notEqual(motifOf({ id: `ready-${r.id}`, title: 'x', subject: '' }), 'book', r.id);
    assert.equal(readyOf(r.de)?.id, r.id);
    assert.equal(readyOf(r.en)?.id, r.id);
  }
  assert.equal(readyDeck('constructor'), null);
});

test('within a deck no answer fits two cards, or a right one would count as wrong', () => {
  for (const r of READY) {
    const seen = new Map<string, string>();
    for (const c of readyDeck(r.id)!.cards) {
      for (const answer of new Set(plain(c.back).split(/,\s+/))) {
        assert.ok(!seen.has(answer), `${r.id}: "${answer}" stands for ${seen.get(answer)} and ${c.front}`);
        seen.set(answer, c.front);
      }
    }
  }
});

test('every answer can be typed, and each of several counts', () => {
  for (const r of READY) {
    for (const c of cardsOf(r.id)) {
      assert.ok(canWrite(c.back), `${r.id}: ${c.back}`);
      if (!c.oneWay) assert.ok(canWrite(c.front), `${r.id}: ${c.front}`);
      for (const answer of plain(c.back).split(/,\s+/)) assert.equal(compareTyped(answer, c.back), 'right', c.back);
    }
  }
  assert.equal(compareTyped('describe', '(to) describe'), 'right');
  assert.equal(compareTyped('to describe', '(to) describe'), 'right');
});

test('an explanation is never asked for, in learning or in a test', () => {
  const cards = cardsOf('devices');
  assert.ok(cards.every((c) => c.oneWay));
  for (const c of cards) {
    for (const step of [0, 1, 2]) assert.equal(questionFor(c, step, true, cards, () => 0.4).shows, 'front');
    assert.ok(canTest(c, 'front') && !canTest(c, 'back'));
  }
  assert.ok(buildDeckTest(cards, 28, 'mixed', () => 0.3).every((x) => x.shows === 'front'));
});

test('the one-way mark is kept when cards are read and joined', () => {
  const [card] = cardsOf('tasks');
  assert.equal(readOwnCards(JSON.parse(JSON.stringify([card])))[0]!.oneWay, true);
  assert.equal(mergeOwnCards([card!], [{ ...card!, back: 'x', changedAt: '2026-12-25T10:00:00.000Z' }], {})[0]!.oneWay, true);
  assert.ok(!('oneWay' in readOwnCards([{ ...card, oneWay: 'yes' }])[0]!));
});

test('a deck has the colour of the subject it names first', () => {
  for (const r of READY.filter((x) => x.subject !== 'Informatik')) assert.equal(subjectKey(deckSubject(r.de, [])), subjectKey(r.subject), r.de);
  assert.equal(subjectKey(deckSubject('English: Business', [])), 'englisch');
  assert.equal(subjectKey(deckSubject('IT: Abkürzungen', [])), 'it');
  assert.equal(deckSubject('Kapitel 3: Verben', []), 'Kapitel 3: Verben');
});

test('the ready-made decks have addresses', () => {
  for (const ready of ['', 'charts']) assert.deepEqual(parseHash(formatHash({ name: 'mycards', ready })), { name: 'mycards', ready });
});
