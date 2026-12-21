import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateOverlay, solveOverlay } from './overlay.ts';

const LEVELS = [1, 2, 3, 4, 5] as const;

test('overlay: every puzzle has eight different answers and exactly one that fits', () => {
  const rng = makeRng(5);
  for (const level of LEVELS) {
    for (let n = 0; n < 40; n++) {
      const p = generateOverlay(rng, level);
      assert.equal(p.options.length, 8);
      assert.equal(new Set(p.options).size, 8);
      assert.ok(p.options.every((o) => o > 0 && o < 256));
      assert.deepEqual(solveOverlay(p.spec, p.options), [p.answer]);
    }
  }
});

test('overlay: the four rules, worked by hand', () => {
  // Strokes 1, 2, 4: cell A = 1+2, cell B = 2+4.
  const grid = (third: (a: number, b: number) => number) => ({ cells: [3, 6, third(3, 6), 48, 96, third(48, 96), 9, 24, null] });
  const options = [9 | 24, 9 & ~24, 9 & 24, 9 ^ 24];
  assert.deepEqual(solveOverlay(grid((a, b) => a | b), options), [0]);
  assert.deepEqual(solveOverlay(grid((a, b) => a & ~b), options), [1]);
  assert.deepEqual(solveOverlay(grid((a, b) => a & b), options), [2]);
  assert.deepEqual(solveOverlay(grid((a, b) => a ^ b), options), [3]);
});
