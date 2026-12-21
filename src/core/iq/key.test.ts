import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeKey, encodeKey } from './key.ts';

test('answer keys survive a round trip', () => {
  for (let n = 0; n < 50; n++) {
    const id = `grid-${n}`;
    for (let index = 0; index < 8; index++) assert.equal(decodeKey(id, encodeKey(id, index)), index);
  }
});

test('the same answer looks different on different puzzles', () => {
  assert.notEqual(encodeKey('a', 3), encodeKey('b', 3));
});

test('a key is not just the answer number', () => {
  const ids = ['grid-1', 'series-7', 'balance-12', 'rot-3', 'net-9', 'en-a4'];
  for (const id of ids) {
    for (let index = 0; index < 5; index++) assert.notEqual(encodeKey(id, index), String(index));
  }
});
