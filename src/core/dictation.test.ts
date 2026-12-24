import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareHeard, dictationsOf } from './dictation.ts';

const wrong = (typed: string, wanted: string, lang = 'en') => compareHeard(typed, wanted, lang).words.filter((w) => !w.ok).map((w) => `${w.text}<${w.typed}`);

test('every level has sentences in both languages, each once and complete', () => {
  for (const lang of ['de', 'en'] as const) for (const level of [1, 2, 3] as const) {
    const list = dictationsOf(lang, level);
    assert.ok(list.length >= 12, `${lang} ${level}`);
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    for (const x of list) {
      assert.match(x.text, /^[A-ZÄÖÜ].*[.?!]$/, x.text);
      assert.ok(!x.text.includes('_') && x.note, x.text);
      assert.ok(compareHeard(x.text, x.text, lang).right, x.text);
    }
  }
});

test('words are compared one by one, a missing or extra one does not shift the rest', () => {
  assert.deepEqual(wrong('She is looking for his keys', 'She is looking for her keys.'), ['her<his']);
  assert.deepEqual(wrong('She looking for her keys', 'She is looking for her keys.'), ['is<']);
  const more = compareHeard('She is is looking for her keys', 'She is looking for her keys.', 'en');
  assert.deepEqual([more.extra, more.words.filter((w) => !w.ok), more.right], [['is'], [], false]);
  assert.deepEqual(wrong('', 'I see.'), ['I<', 'see.<']);
  assert.equal(compareHeard('she  is looking for her keys', 'She is looking for her keys.', 'en').right, true);
});

test('German counts capital letters, English does not; the first word may start either way', () => {
  assert.deepEqual(wrong('der hund schläft', 'Der Hund schläft.', 'de'), ['Hund<hund']);
  assert.ok(compareHeard('i will call you', 'I will call you.', 'en').right);
  assert.deepEqual(wrong('Er sagt, das er kommt', 'Er sagt, dass er kommt.', 'de-DE'), ['dass<das']);
});

test('commas are counted, but a sentence is right without them', () => {
  const none = compareHeard('Er sagt dass er kommt', 'Er sagt, dass er kommt.', 'de');
  assert.deepEqual([none.right, none.commas], [true, 1]);
  assert.equal(compareHeard('Er sagt, dass, er kommt', 'Er sagt, dass er kommt.', 'de').commas, 1);
  assert.equal(compareHeard('Er sagt, dass er kommt', 'Er sagt, dass er kommt.', 'de').commas, 0);
});

test('the apostrophe of a phone is an apostrophe', () => {
  assert.ok(compareHeard('I don’t know', "I don't know.", 'en').right);
});
