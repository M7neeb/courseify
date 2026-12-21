import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORDS, validateWords, type WordsItem } from './words.ts';

for (const lang of ['en', 'de'] as const) {
  const items = WORDS[lang];
  const scored = items.filter((i) => !i.practice);

  test(`${lang}: enough analogies and vocabulary items, one practice item`, () => {
    assert.ok(scored.filter((i) => i.type === 'analogy').length >= 36);
    assert.ok(scored.filter((i) => i.type === 'vocab').length >= 30);
    assert.equal(items.filter((i) => i.practice).length, 1);
  });

  test(`${lang}: every item is well formed`, () => {
    assert.deepEqual(validateWords(items), []);
    for (const i of items) assert.ok(i.id.startsWith(`${lang}-`), i.id);
  });

  test(`${lang}: difficulty is spread from easy to hard`, () => {
    for (const type of ['analogy', 'vocab'] as const) {
      const bs = scored.filter((i) => i.type === type).map((i) => i.b);
      for (const b of bs) assert.ok(b >= -2.5 && b <= 2.5);
      assert.ok(bs.filter((b) => b < -1).length >= 6, `${lang} ${type} easy`);
      assert.ok(bs.filter((b) => b > 1).length >= 6, `${lang} ${type} hard`);
    }
  });
}

test('the two languages share no ids', () => {
  const en = new Set(WORDS.en.map((i) => i.id));
  assert.ok(WORDS.de.every((i) => !en.has(i.id)));
});

test('validation catches duplicate options and a missing answer', () => {
  const bad: WordsItem[] = [
    { id: 'en-x1', type: 'vocab', prompt: 'big', options: ['large', 'Large', 'small', 'tall', 'wide'], answer: 0, b: 0, reviewed: false },
    { id: 'en-x2', type: 'vocab', prompt: 'quick', options: ['fast', 'slow', 'late', 'loud', 'calm'], answer: 7, b: 0, reviewed: false },
    { id: 'en-x2', type: 'vocab', prompt: 'quick', options: ['fast', 'slow', 'late', 'loud'], answer: 0, b: 0, reviewed: false }
  ];
  const problems = validateWords(bad);
  assert.ok(problems.some((p) => p.includes('en-x1')));
  assert.ok(problems.some((p) => p.includes('en-x2') && p.includes('answer')));
  assert.ok(problems.some((p) => p.includes('duplicate id')));
  assert.ok(problems.some((p) => p.includes('5 options')));
});
