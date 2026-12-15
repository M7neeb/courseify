import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countAt, countFrom, countMs } from './countUp.ts';

test('a number counts only when it changed since it was last seen', () => {
  assert.equal(countFrom(undefined, 40), null);
  assert.equal(countFrom('12', 40), null);
  assert.equal(countFrom(Number.NaN, 40), null);
  assert.equal(countFrom(40, 40), null);
  assert.equal(countFrom(25, 40), 25);
  assert.equal(countFrom(60, 40), 60);
});

test('the count starts at the old number, ends exactly at the new one, and slows at the end', () => {
  assert.equal(countAt(25, 40, 0), 25);
  assert.equal(countAt(25, 40, 1), 40);
  assert.equal(countAt(25, 40, 3), 40);
  assert.ok(countAt(0, 100, 0.5) > 50);
  assert.equal(countAt(60, 40, 1), 40);
});

test('bigger jumps take a little longer, within limits', () => {
  assert.ok(countMs(0, 5) < countMs(0, 5000));
  assert.ok(countMs(0, 10 ** 9) <= 1100);
  assert.ok(countMs(3, 4) >= 450);
});
