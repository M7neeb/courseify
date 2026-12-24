import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxesOf, canTurn, coverGroup, fromBase64, isPlain, isWhole, picturesOf, readBackupPhotos, readPictures, saveCovers, tidyCover, toBase64 } from './cardPictures.ts';
import { buildDeckTest, canTest, decoys, questionFor } from './deckLearn.ts';
import { addCards, cardsToText, editCard, mergeOwnCards, readOwnCards } from './ownCards.ts';
import { orphans } from './photos.ts';

const P = 'p-mabc1234-abcd1234';
const Q = 'p-mabc1234-ffff0000';
const NOW = new Date('2026-12-24T10:00:00Z');
const LATER = new Date('2026-12-24T11:00:00Z');
const boxes = (...labels: string[]) => labels.map((label, i) => ({ x: i * 20, y: 10, w: 10, h: 5, label }));

test('a side is a text, a picture or both; a card needs two sides', () => {
  assert.ok(isWhole({ front: '', back: 'Diode', picture: P }) && isWhole({ front: 'Diode', back: '', backPicture: P }));
  assert.ok(!isWhole({ front: '', back: 'Diode' }) && !isWhole({ front: '', back: '', picture: P }));
  assert.ok(isPlain({ front: 'a', back: 'b' }) && !isPlain({ front: 'a', back: 'b', picture: P }));
  const { cards, added, repeats } = addCards([], [{ front: '', back: 'Diode', picture: P }, { front: '', back: 'Diode', picture: Q }, { front: '', back: 'Diode', picture: P }, { front: '', back: 'x' }], 'ET', NOW);
  assert.deepEqual([added.length, repeats, cards.map((c) => c.picture)], [2, 1, [P, Q]]);
});

test('pictures are read back, checked and merged with the newer text', () => {
  const [card] = addCards([], [{ front: 'a', back: 'b', picture: P, backPicture: Q }], 'ET', NOW).cards;
  assert.deepEqual(readOwnCards(JSON.parse(JSON.stringify([card])))[0], card);
  assert.deepEqual(readPictures({ picture: 'x', backPicture: 5, covers: { areas: [], at: 0 } }), {});
  // Spots need their picture, and "at" has to be one of them.
  assert.deepEqual(readPictures({ covers: { areas: [{ x: 1, y: 1, w: 5, h: 5 }], at: 0 } }), {});
  assert.deepEqual(readPictures({ picture: P, covers: { areas: [{ x: 1, y: 1, w: 5, h: 5 }], at: 1 } }), { picture: P });
  const edited = editCard([card!], card!.id, { front: 'a', back: 'b', deck: 'ET', picture: Q }, LATER);
  assert.deepEqual(picturesOf(edited[0]!), [Q]);
  assert.deepEqual(picturesOf(mergeOwnCards([card!], edited, {})[0]!), [Q]);
  assert.deepEqual(picturesOf(mergeOwnCards(edited, [card!], {})[0]!), [Q]);
  // Without a picture and without a text there is nothing to save.
  assert.equal(editCard([card!], card!.id, { front: '', back: 'b', deck: 'ET' }, LATER)[0], card);
});

test('a picture on a card is not cleared out', () => {
  const [card] = addCards([], [{ front: '', back: 'b', picture: P }], 'ET', NOW).cards;
  assert.deepEqual(orphans([P, Q], [{ photos: picturesOf(card!) }], Date.parse('2099-01-01')), [Q]);
});

test('boxes stay on the picture', () => {
  assert.deepEqual(tidyCover({ x: 95, y: -4, w: 20, h: 0.2 }), { x: 80, y: 0, w: 20, h: 1.5 });
  assert.deepEqual(tidyCover({ x: 10.04, y: 10.06, w: 200, h: 5 }), { x: 0, y: 10.1, w: 100, h: 5 });
});

test('one picture with three labels makes three cards, and changing it keeps what was learned', () => {
  const first = saveCovers([], P, 'ET', boxes('Quelle', 'Schalter', ''), 'Stromkreis', NOW);
  assert.equal(first.length, 3);
  assert.equal(new Set(first.map((c) => c.id)).size, 3);
  assert.ok(first.every((c) => c.front === 'Stromkreis' && c.covers!.areas.length === 3 && isWhole(c) && !canTurn(c)));
  const learned = first.map((c, i) => (i === 1 ? { ...c, startedAt: NOW.toISOString() } : c));
  const group = coverGroup(learned, P, 'ET');
  const other = addCards([], [{ front: 'x', back: 'y' }], 'ET', NOW).cards;
  // The first box goes, a new one comes, the second gets a better name.
  const edit = boxesOf(group).slice(1).map((b) => (b.label === 'Schalter' ? { ...b, label: 'Taster' } : b));
  const next = saveCovers([...other, ...learned], P, 'ET', [...edit, ...boxes('Lampe')], 'Stromkreis', LATER);
  const after = coverGroup(next, P, 'ET');
  assert.deepEqual(after.map((c) => c.back), ['Taster', '', 'Lampe']);
  assert.equal(after[0]!.id, learned[1]!.id);
  assert.equal(after[0]!.startedAt, NOW.toISOString());
  assert.equal(after[0]!.createdAt, NOW.toISOString());
  assert.ok(next.some((c) => c.front === 'x') && !next.some((c) => c.id === learned[0]!.id));
  assert.deepEqual(readOwnCards(JSON.parse(JSON.stringify(after))), [...after].sort((a, b) => (a.id < b.id ? -1 : 1)));
  // Saving with no box left takes the cards away.
  assert.deepEqual(saveCovers(next, P, 'ET', [], '', LATER), other);
});

test('a spot whose card was deleted is not covered any more', () => {
  const cards = saveCovers([], P, 'ET', boxes('a', 'b', 'c'), '', NOW).filter((c) => c.back !== 'b');
  assert.deepEqual(boxesOf(coverGroup(cards, P, 'ET')).map((b) => b.label), ['a', 'c']);
});

test('learning: labels are choices for each other, a card without words is judged by the learner', () => {
  const cards = saveCovers([], P, 'ET', boxes('Quelle', 'Schalter', 'Lampe', ''), '', NOW);
  const q = questionFor(cards[0]!, 0, true, cards);
  assert.equal(q.how, 'pick');
  assert.deepEqual([...q.options!].sort(), ['Lampe', 'Quelle', 'Schalter']);
  assert.deepEqual(decoys(cards[0]!, cards, 'back').sort(), ['Lampe', 'Schalter']);
  // A covered spot is never asked the other way round.
  assert.deepEqual(questionFor(cards[0]!, 2, true, cards), { shows: 'front', how: 'type' });
  assert.deepEqual(questionFor(cards[3]!, 0, true, cards), { shows: 'front', how: 'self' });
  const [photo] = addCards([], [{ front: 'Diode', back: '', backPicture: P }], 'ET', NOW).cards;
  assert.equal(questionFor(photo!, 0, true, [photo!, ...cards]).how, 'self');
  assert.deepEqual(questionFor(photo!, 2, true, [photo!]), { shows: 'back', how: 'type' });
});

test('a written test shows pictures, and asks only what can be written', () => {
  const cards = [...saveCovers([], P, 'ET', boxes('Quelle', ''), '', NOW), ...addCards([], [{ front: 'dog', back: 'Hund' }, { front: 'Diode', back: '', backPicture: P }, { front: '', back: 'Spule', picture: Q }], 'ET', NOW).cards];
  const asked = (direction: 'front' | 'back' | 'mixed') => buildDeckTest(cards, 99, direction, () => 0.3).map((x) => `${cards.find((c) => c.id === x.id)!.back || cards.find((c) => c.id === x.id)!.front} ${x.shows}`).sort();
  assert.deepEqual(asked('front'), ['Hund front', 'Quelle front', 'Spule front']);
  assert.deepEqual(asked('back'), ['Diode back', 'Hund back']);
  const mixed = asked('mixed');
  assert.equal(mixed.length, 4);
  assert.ok(mixed.includes('Quelle front') && mixed.includes('Diode back') && mixed.includes('Spule front'));
  assert.ok(!canTest(cards[1]!, 'front'));
});

test('a text file holds only cards that are text', () => {
  const cards = addCards([], [{ front: 'dog', back: 'Hund' }, { front: 'pic', back: 'Spule', picture: P }], 'ET', NOW).cards;
  const text = cardsToText(cards);
  assert.ok(text.includes('dog') && !text.includes('Spule'));
});

test('pictures travel in the backup file as text', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, ...Array.from({ length: 70_000 }, (_, i) => i % 256)]).buffer;
  const text = toBase64(jpeg);
  assert.deepEqual(new Uint8Array(fromBase64(text)), new Uint8Array(jpeg));
  assert.deepEqual(Object.keys(readBackupPhotos({ [P]: text, nope: text, [Q]: 'PHN2Zz4=' })), [P]);
  for (const bad of [null, [], 'x']) assert.deepEqual(readBackupPhotos(bad), {});
});
