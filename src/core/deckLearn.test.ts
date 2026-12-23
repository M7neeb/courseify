import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answered, buildDeckTest, canWrite, decoys, keepLearn, learnProgress, letters, nextCard, outcomeOf, questionFor, readLearn, specialLetters, startLearn, STEPS, testPoints } from './deckLearn.ts';

const deck = [
  ['the dog', 'der Hund'], ['the cat', 'die Katze'], ['the hand', 'die Hand'], ['the house', 'das Haus'], ['the mouse', 'die Maus'], ['to run', 'laufen'], ['to eat', 'essen'], ['quickly', 'schnell'], ['because', 'weil']
].map(([front, back], i) => ({ id: `c${i}`, front: front!, back: back! }));
const ids = deck.map((c) => c.id);

test('every card is asked three times when all goes well, never twice in a row, and then it is over', () => {
  let l = startLearn(ids, true);
  const asked: string[] = [];
  for (let k = 0; k < 200; k++) {
    const c = nextCard(l);
    if (!c) break;
    asked.push(c.id);
    l = answered(l, c.id, 'right');
  }
  assert.equal(asked.length, ids.length * STEPS);
  assert.deepEqual([...l.done.map((d) => d.id)].sort(), [...ids].sort());
  asked.forEach((id, i) => assert.notEqual(id, asked[i + 1]));
  assert.deepEqual(learnProgress(l), { done: 9, total: 9, share: 1 });
});

test('a card that went wrong goes a step back, comes again soon, and is remembered as hard', () => {
  let l = startLearn(ids, false);
  const first = nextCard(l)!.id;
  l = answered(l, first, 'right');
  assert.equal(l.active.find((c) => c.id === first)!.step, 1);
  // Two others, then the next time it fails.
  let wait = 0;
  while (nextCard(l)!.id !== first) (l = answered(l, nextCard(l)!.id, 'right')), wait++;
  l = answered(l, first, 'wrong');
  assert.deepEqual([l.active.find((c) => c.id === first)!.step, l.active.find((c) => c.id === first)!.slips], [0, 1]);
  let gap = 0;
  while (nextCard(l)!.id !== first) (l = answered(l, nextCard(l)!.id, 'right')), gap++;
  assert.ok(gap >= 1 && gap <= 6, `${gap}`);
  // A slip of the pen costs nothing but another turn.
  const before = l.active.find((c) => c.id === first)!;
  l = answered(l, first, 'close');
  const after = l.active.find((c) => c.id === first)!;
  assert.deepEqual([after.step, after.slips], [before.step, before.slips]);
  for (let k = 0; k < 200 && nextCard(l); k++) l = answered(l, nextCard(l)!.id, 'right');
  assert.equal(l.done.find((d) => d.id === first)!.slips, 1);
  assert.ok(wait >= 2);
});

test('it always ends, also with one card and with somebody who guesses', () => {
  let seed = 3;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (const n of [1, 2, 7, 40]) {
    let l = startLearn(Array.from({ length: n }, (_, i) => `x${i}`), true);
    let turns = 0;
    while (nextCard(l) && turns < 5000) (l = answered(l, nextCard(l)!.id, rnd() < 0.6 ? 'right' : rnd() < 0.5 ? 'close' : 'wrong')), turns++;
    assert.equal(l.done.length, n, `${n} after ${turns}`);
  }
  assert.equal(nextCard(startLearn([], true)), null);
});

test('it goes on after the app was closed, with cards added and deleted meanwhile', () => {
  let l = startLearn(ids, true);
  for (let k = 0; k < 14; k++) l = answered(l, nextCard(l)!.id, 'right');
  const now = new Date(2026, 11, 24, 18);
  const text = keepLearn(l, now);
  assert.deepEqual(readLearn(text, ids, now), l);
  const gone = l.active[0]!.id;
  const again = readLearn(text, [...ids.filter((id) => id !== gone), 'new'], now)!;
  const all = [...again.active, ...again.done].map((c) => c.id).concat(again.waiting);
  assert.ok(!all.includes(gone) && all.includes('new'));
  assert.equal(new Set(all).size, all.length);
  assert.equal(readLearn(text, ids, new Date(2026, 11, 29)), null);
  // A run over a few picked ones stays with those.
  assert.deepEqual(readLearn(keepLearn(startLearn(['c1', 'c2'], true, true), now), ids, now), startLearn(['c1', 'c2'], true, true));
  for (const bad of [null, '', '{', '{}', '{"on":1}', '[]', '{"on":99999999999999,"learn":{"active":[null],"waiting":[3],"done":[{}]}}']) assert.equal(readLearn(bad, ids, now), null, String(bad));
});

test('the wrong answers are of the same kind, never right themselves', () => {
  const got = decoys(deck[1]!, deck, 'back');
  assert.equal(got.length, 3);
  assert.ok(got.includes('die Hand') && got.includes('die Maus'), String(got));
  const two = [...deck, { id: 'd', front: 'the dog', back: 'der Köter' }, { id: 'e', front: 'hound', back: 'der Hund' }];
  assert.ok(!decoys(deck[0]!, two, 'back').some((x) => x === 'der Köter' || x === 'der Hund'));
  const q = questionFor(deck[0]!, 0, true, deck);
  assert.equal(q.how, 'pick');
  assert.ok(q.options!.includes('der Hund') && new Set(q.options).size === 4);
  // Too few to choose from: it is written at once.
  assert.equal(questionFor(deck[0]!, 0, true, deck.slice(0, 2)).how, 'type');
  assert.deepEqual(questionFor(deck[0]!, 2, true, deck), { shows: 'back', how: 'type' });
  assert.deepEqual(questionFor(deck[0]!, 2, false, deck), { shows: 'front', how: 'type' });
  assert.equal(questionFor({ id: 'x', front: 'Ohm', back: 'Der Strom ist gleich der Spannung geteilt durch den Widerstand.' }, 1, true, deck).how, 'self');
  assert.ok(!canWrite('$U = R \\cdot I$') && !canWrite('one\ntwo') && canWrite('to look forward to'));
});

test('what was written is compared letter by letter', () => {
  const mark = (given: string, wanted: string) => letters(given, wanted).map((p) => (p.ok ? p.text : `[${p.text}]`)).join('');
  assert.equal(mark('neccessary', 'necessary'), 'necessary');
  assert.equal(mark('necesary', 'necessary'), 'neces[s]ary');
  assert.equal(mark('recieve', 'receive').replace(/[[\]]/g, ''), 'receive');
  assert.match(mark('recieve', 'receive'), /\[/);
  assert.equal(mark('hund', 'der Hund'), '[der ]Hund');
  assert.equal(mark('hound', 'dog, hound'), 'hound');
  assert.equal(mark('table', 'chair'), '[chair]');
  assert.equal(mark('', 'chair'), '[chair]');
  assert.deepEqual([outcomeOf('the dog', 'the dog'), outcomeOf('necesary', 'necessary'), outcomeOf('cat', 'dog')], ['right', 'close', 'wrong']);
  assert.deepEqual(specialLetters(['garçon', 'été', 'déjà']), ['à', 'ç', 'é']);
  assert.deepEqual([...specialLetters(['die Straße'])].sort(), [...'äöüß'].sort());
  assert.deepEqual(specialLetters(['собака', 'кошка и мышь ходят быстро, потому что']), []);
});

test('a test on the deck: no card twice, both ways when asked, half a point for a slip', () => {
  const t = buildDeckTest(deck, 6, 'mixed');
  assert.equal(new Set(t.map((x) => x.id)).size, 6);
  assert.equal(t.filter((x) => x.shows === 'back').length, 3);
  assert.equal(buildDeckTest(deck, 99, 'front').length, 9);
  assert.deepEqual(testPoints(['right', 'right', 'close', 'wrong']), { points: 2.5, total: 4, percent: 63 });
  assert.deepEqual(testPoints([]), { points: 0, total: 0, percent: 0 });
});
