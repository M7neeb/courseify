import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateFold, sheetsAfter, solveFold, unfold } from './fold.ts';

const mask = (...cells: number[]) => cells.reduce((m, c) => m | (1 << c), 0);

test('fold: worked by hand', () => {
  // Right half onto the left, one hole in the top left corner: its twin is in the top right corner.
  assert.equal(unfold({ folds: ['left'], punch: [0] }), mask(0, 3));
  // Then the bottom half up as well: four corners.
  assert.equal(unfold({ folds: ['left', 'up'], punch: [0] }), mask(0, 3, 12, 15));
  // Twice in the same direction: the second fold line is a quarter of the way in.
  assert.equal(unfold({ folds: ['left', 'left'], punch: [0] }), mask(0, 1, 2, 3));
  assert.deepEqual(sheetsAfter(['right', 'down']), [{ x0: 2, x1: 4, y0: 0, y1: 4 }, { x0: 2, x1: 4, y0: 2, y1: 4 }]);
});

test('fold: every hole goes through all layers, and one answer fits', () => {
  const rng = makeRng(9);
  for (const level of [1, 2, 3, 4, 5] as const) {
    for (let n = 0; n < 40; n++) {
      const p = generateFold(rng, level);
      assert.equal(p.options.length, 6);
      assert.equal(new Set(p.options).size, 6);
      const holes = unfold(p.spec).toString(2).replaceAll('0', '').length;
      assert.equal(holes, p.spec.punch.length * 2 ** p.spec.folds.length);
      assert.deepEqual(solveFold(p.spec, p.options), [p.answer]);
      const last = sheetsAfter(p.spec.folds).at(-1)!;
      for (const c of p.spec.punch) assert.ok(c % 4 >= last.x0 && c % 4 < last.x1 && Math.floor(c / 4) >= last.y0 && Math.floor(c / 4) < last.y1);
    }
  }
});
