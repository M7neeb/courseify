import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../iq/rng.ts';
import { bestSpeed, MARKS, ROW, speedRow, speedScore } from './speed.ts';

test('a row holds one of the two marks exactly when it says so, and no mark twice', () => {
  const rng = makeRng(8);
  let hits = 0;
  for (let n = 0; n < 2000; n++) {
    const r = speedRow(rng);
    assert.equal(r.row.length, ROW);
    assert.equal(new Set(r.row).size, ROW);
    assert.notEqual(r.look[0], r.look[1]);
    assert.ok([...r.row, ...r.look].every((m) => m >= 0 && m < MARKS));
    assert.equal(r.row.filter((m) => r.look.includes(m)).length, r.hit ? 1 : 0);
    if (r.hit) hits++;
  }
  assert.ok(hits > 900 && hits < 1100, String(hits));
});

test('a miss has a lookalike in the row, so a glance is not enough', () => {
  const rng = makeRng(2);
  for (let n = 0; n < 300; n++) {
    const r = speedRow(rng);
    if (!r.hit) assert.ok(r.row.some((m) => r.look.includes(m ^ 1)));
  }
});

test('wrong answers are taken off, and the best run is the highest score', () => {
  assert.equal(speedScore({ right: 40, wrong: 3 }), 37);
  assert.equal(speedScore({ right: 5, wrong: 9 }), 0);
  const run = (id: string, right: number, wrong: number) => ({ id, at: '', right, wrong });
  assert.equal(bestSpeed([run('a', 40, 10), run('b', 35, 1), run('c', 34, 0)])!.id, 'b');
  assert.equal(bestSpeed([]), undefined);
});
