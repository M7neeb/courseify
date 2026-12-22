import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateNumberGrid, solveNumberGrid } from './numberGrid.ts';

test('number grid: worked by hand', () => {
  assert.deepEqual(solveNumberGrid({ rows: [[3, 4, 7], [5, 9, 14], [8, 2, 10], [6, 7, null]] }, [13, 12, 42, 14]), [0]);
  // First times second, less the second.
  assert.deepEqual(solveNumberGrid({ rows: [[3, 4, 8], [5, 7, 28], [6, 2, 10], [4, 9, null]] }, [36, 27, 32, 28]), [1]);
});

test('number grid: two rules that both fit the rows give two answers', () => {
  // Doubling the first number and adding both fit when the two are equal.
  assert.equal(solveNumberGrid({ rows: [[2, 2, 4], [3, 3, 6], [5, 5, 10], [4, 7, null]] }, [11, 8]).length, 2);
});

test('number grid: five different positive answers and exactly one that fits', () => {
  const rng = makeRng(6);
  for (const level of [1, 2, 3, 4, 5, 6] as const) {
    for (let n = 0; n < 40; n++) {
      const p = generateNumberGrid(rng, level);
      assert.equal(new Set(p.options).size, 5);
      assert.ok(p.options.every((v) => v > 0));
      assert.deepEqual(solveNumberGrid(p.spec, p.options), [p.answer]);
    }
  }
});
