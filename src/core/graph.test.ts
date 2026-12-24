import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortNum } from './graph.ts';

test('the numbers at a graph are short, and German ones have a comma', () => {
  assert.equal(shortNum(1.2), '1.2');
  assert.equal(shortNum(1.2, 'de'), '1,2');
  assert.equal(shortNum(-0.256, 'de'), '-0,26');
  assert.equal(shortNum(120.4, 'de'), '120');
  assert.equal(shortNum(3, 'de'), '3');
  assert.equal(shortNum(NaN, 'de'), '–');
});
