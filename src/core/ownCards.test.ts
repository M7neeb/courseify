import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardLevels, addCards, cardsToText, deckList, editCard, gradeCard, cardMarkdown, compareTyped, mergeOwnCards, NEW_PER_DAY, readOwnCards, renameDeck, setVoices, todaysCards, touchCards, type OwnCard } from './ownCards.ts';

const T0 = new Date('2026-12-22T10:00:00.000Z');
const later = (days: number, hours = 0) => new Date(T0.getTime() + days * 86_400_000 + hours * 3_600_000);
const pairs = (n: number) => Array.from({ length: n }, (_, i) => ({ front: `f${i}`, back: `b${i}` }));
const add = (cards: OwnCard[], list: { front: string; back: string }[], deck = 'Words', now = T0) => addCards(cards, list, deck, now).cards;

test('added cards are trimmed, need both sides, and skip exact repeats in the same deck', () => {
  const first = addCards([], [{ front: ' der Hund ', back: 'dog' }, { front: 'x', back: ' ' }], ' Words ', T0);
  assert.equal(first.added.length, 1);
  assert.deepEqual([first.cards[0]!.front, first.cards[0]!.back, first.cards[0]!.deck], ['der Hund', 'dog', 'Words']);
  const again = addCards(first.cards, [{ front: 'Der Hund', back: 'dog' }, { front: 'der Hund', back: 'hound' }], 'Words', T0);
  assert.equal(again.repeats, 1);
  assert.equal(again.added.length, 1);
  assert.equal(addCards(first.cards, [{ front: 'der Hund', back: 'dog' }], 'Animals', T0).added.length, 1);
  const many = addCards([], pairs(300), 'Words', T0).cards;
  assert.equal(new Set(many.map((c) => c.id)).size, 300);
});

test('a big new deck comes in small portions, and the portion does not refill the same day', () => {
  let cards = add([], pairs(50));
  let today = todaysCards(cards, T0);
  assert.equal(today.fresh.length, NEW_PER_DAY);
  assert.equal(today.waiting, 50 - NEW_PER_DAY);
  assert.equal(today.fresh[0]!.front, 'f0');
  for (const c of today.fresh) cards = gradeCard(cards, c.id, 'good', T0);
  today = todaysCards(cards, later(0, 1));
  assert.deepEqual([today.due.length, today.fresh.length], [0, 0]);
  assert.equal(todaysCards(cards, later(1)).fresh.length, NEW_PER_DAY);
});

test('one deck can be studied alone, sharing the daily portion of new cards', () => {
  const cards = add(add([], pairs(15), 'A'), pairs(15), 'B');
  assert.equal(todaysCards(cards, T0, 'B').fresh.length, 15);
  assert.equal(todaysCards(cards, T0).fresh.length, NEW_PER_DAY);
});

test('a missed card is due again the next day, a known one later, and it grows each time', () => {
  let cards = add([], pairs(2));
  const [a, b] = cards as [OwnCard, OwnCard];
  cards = gradeCard(gradeCard(cards, a.id, 'again', T0), b.id, 'good', T0);
  // Known on the second try the same day: it still comes back tomorrow.
  cards = gradeCard(cards, a.id, 'good', later(0, 0.1));
  const due = (now: Date) => todaysCards(cards, now).due.map((c) => c.id);
  assert.deepEqual(due(later(1)), [a.id]);
  assert.ok(due(later(7)).includes(b.id));
  const first = cards.find((c) => c.id === b.id)!.review!.scheduledDays;
  cards = gradeCard(cards, b.id, 'good', later(first));
  cards = gradeCard(cards, b.id, 'good', later(first + 7));
  assert.ok(cards.find((c) => c.id === b.id)!.review!.scheduledDays > 7);
});

test('editing keeps the schedule, and an empty side is refused', () => {
  let cards = gradeCard(add([], pairs(1)), add([], pairs(1))[0]!.id, 'good', T0);
  const id = cards[0]!.id;
  cards = gradeCard(cards, id, 'good', T0);
  const edited = editCard(cards, id, { front: 'new', back: 'b0', deck: 'Other' }, later(1));
  assert.equal(edited[0]!.front, 'new');
  assert.deepEqual(edited[0]!.review, cards[0]!.review);
  assert.equal(edited[0]!.changedAt, later(1).toISOString());
  assert.equal(editCard(cards, id, { front: ' ', back: 'b', deck: 'x' }, later(1)), cards);
});

test('decks are listed by name with their counts, and renaming onto another deck joins them', () => {
  const cards = add(add([], pairs(2), 'Zoo'), pairs(3), 'Älteres');
  assert.deepEqual(deckList(cards, T0).map((d) => [d.name, d.total, d.ready]), [['Älteres', 3, 3], ['Zoo', 2, 2]]);
  const joined = renameDeck(cards, 'Zoo', 'Älteres', later(1));
  assert.deepEqual(deckList(joined, T0).map((d) => [d.name, d.total]), [['Älteres', 5]]);
});

test('the decks add up to what the day asks for', () => {
  const cards = ['A', 'B', 'C'].reduce((all, deck) => add(all, pairs(NEW_PER_DAY), deck), [] as OwnCard[]);
  const day = todaysCards(cards, T0);
  assert.equal(day.fresh.length, NEW_PER_DAY);
  assert.equal(deckList(cards, T0).reduce((n, d) => n + d.ready, 0), NEW_PER_DAY);
});

test('two devices: the newer text wins, the newer review wins, and a deleted card stays deleted', () => {
  const base = add([], pairs(3));
  const [a, b, c] = base as [OwnCard, OwnCard, OwnCard];
  const mine = editCard(base, a.id, { front: 'mine', back: 'b0', deck: 'Words' }, later(1));
  const theirs = gradeCard(base, a.id, 'good', later(2));
  const gone = { [`card:${b.id}`]: later(1).toISOString() };
  const merged = mergeOwnCards(mine, theirs, gone);
  assert.deepEqual(merged.map((x) => x.id), [a.id, c.id].sort());
  const joined = merged.find((x) => x.id === a.id)!;
  assert.equal(joined.front, 'mine');
  assert.equal(joined.review?.reps, 1);
  assert.deepEqual(mergeOwnCards(merged, theirs, gone), merged);
  assert.deepEqual(mergeOwnCards(theirs, mine, gone), merged);
  // Brought back on purpose (undo, or a restored backup) after it was deleted.
  assert.equal(mergeOwnCards(touchCards(base, later(3)), [], gone).length, 3);
});

test('damaged saved cards are dropped or repaired', () => {
  const [good] = add([], pairs(1));
  assert.deepEqual(readOwnCards(undefined), []);
  assert.deepEqual(readOwnCards([good, null, { id: 'x' }, { ...good, id: 'y', review: { due: 'nonsense' } }]).map((c) => [c.id, c.review]), [[good!.id, undefined], ['y', undefined]].sort());
});

test('typed line breaks stay, except inside a formula or a code block', () => {
  assert.equal(cardMarkdown('one\ntwo\n\nthree'), 'one  \ntwo\n\nthree');
  assert.equal(cardMarkdown('$$a\n= b$$'), '$$a\n= b$$');
  assert.equal(cardMarkdown('```\na\nb\n```'), '```\na\nb\n```');
});

test('the export has one line per card', () => {
  const cards = add([], [{ front: 'a\nb', back: '**c**' }]);
  assert.ok(cardsToText(cards).includes('a b\tc\tWords'));
});

test('a typed answer is compared by its words, not its marks or case', () => {
  const same: [string, string][] = [['the dog', 'The dog.'], ['dog', 'the dog, dog'], ['hound', 'dog / hound'], ['Hund', '**der Hund**; Hund'], ['to go', 'to go (somewhere)'], ['größe', 'Größe'], ['x = 2', '$x = 2$'], ['3,5', '3,5'], ['3,5 V', '3.5 V'], ['2.4', '2,4']];
  for (const [given, back] of same) assert.equal(compareTyped(given, back), 'right', `${given} | ${back}`);
  assert.equal(compareTyped('conducter', 'conductor'), 'close');
  assert.equal(compareTyped('cat', 'car'), 'different');
  assert.equal(compareTyped('12', '13'), 'different');
  assert.equal(compareTyped('1000 volt', '1001 volt'), 'different');
  assert.equal(compareTyped('', 'x'), 'different');
  assert.equal(compareTyped('.', '!'), 'different');
});

test('a card keeps its pronunciation through a sync, and a deck can be given one', () => {
  const now = new Date(2026, 11, 24);
  const { cards } = addCards([], [{ front: 'der Hund', back: 'the dog' }], 'A1', new Date(2026, 11, 1), 'de-DE');
  const theirs = gradeCard(cards, cards[0]!.id, 'good', now);
  assert.equal(mergeOwnCards(cards, theirs, {})[0]!.voice, 'de-DE');
  const set = setVoices(cards, 'A1', '', 'en-GB', now);
  assert.deepEqual([set[0]!.voice, set[0]!.backVoice], [undefined, 'en-GB']);
  // The later choice wins, on either side.
  for (const merged of [mergeOwnCards(cards, set, {}), mergeOwnCards(set, cards, {})]) assert.deepEqual([merged[0]!.voice, merged[0]!.backVoice], [undefined, 'en-GB']);
  assert.equal(readOwnCards(JSON.parse(JSON.stringify(set)))[0]!.backVoice, 'en-GB');
  assert.equal(setVoices(cards, 'other', 'en-GB', '', now)[0], cards[0]);
});

test('cards are new, being learned or firm', () => {
  const now = new Date('2026-12-24T10:00:00Z');
  let cards = addCards([], [{ front: 'a', back: '1' }, { front: 'b', back: '2' }, { front: 'c', back: '3' }], 'X', now).cards;
  assert.deepEqual(cardLevels(cards), { fresh: 3, learning: 0, firm: 0 });
  cards = gradeCard(cards, cards[0]!.id, 'good', now);
  assert.deepEqual(cardLevels(cards), { fresh: 2, learning: 1, firm: 0 });
  // Known again and again on the day it comes back.
  for (let i = 0; i < 8; i++) cards = gradeCard(cards, cards[0]!.id, 'good', new Date(cards[0]!.review!.due));
  assert.deepEqual(cardLevels(cards), { fresh: 2, learning: 0, firm: 1 });
  assert.deepEqual(cardLevels([]), { fresh: 0, learning: 0, firm: 0 });
});
