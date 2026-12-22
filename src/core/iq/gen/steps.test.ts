import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateSteps, solveSteps, type StepsSpec } from './steps.ts';

test('steps: worked by hand', () => {
  // The disc goes 1 on each time, the arrow 1, 2, 3, 4 and so 5 next.
  const spec: StepsSpec = { walkers: ['disc', 'arrow'], frames: [[0, 0], [1, 1], [2, 3], [3, 6], [4, 2]] };
  assert.deepEqual(solveSteps(spec, [[5, 7], [5, 6], [4, 7], [6, 7]]), [0]);
  // 2 on, 1 back, 2 on, 1 back, so 2 on.
  assert.deepEqual(solveSteps({ walkers: ['square'], frames: [[0], [2], [1], [3], [2]] }, [[1], [3], [4], [5]]), [2]);
});

test('steps: eight different frames, one fits, and nothing covers anything else', () => {
  const rng = makeRng(3);
  for (const level of [1, 2, 3, 4, 5, 6] as const) {
    for (let n = 0; n < 40; n++) {
      const p = generateSteps(rng, level);
      assert.equal(new Set(p.options.map(String)).size, 8);
      assert.deepEqual(solveSteps(p.spec, p.options), [p.answer]);
      for (const f of [...p.spec.frames, ...p.options]) {
        const places = f.filter((_, w) => p.spec.walkers[w] !== 'arrow');
        assert.equal(new Set(places).size, places.length);
      }
    }
  }
});

test('steps: the right place of each figure is no more common among the options than a wrong one', () => {
  const rng = makeRng(4);
  for (let n = 0; n < 60; n++) {
    const p = generateSteps(rng, 6);
    p.spec.walkers.forEach((_, w) => {
      const right = p.options.filter((o) => o[w] === p.options[p.answer][w]).length;
      assert.equal(right, 4);
    });
  }
});
