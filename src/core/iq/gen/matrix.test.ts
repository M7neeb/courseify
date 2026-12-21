import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { cellDistance, generateGrid, generateOdd, sameCell, solveGrid, solveOdd } from './matrix.ts';

const LEVELS = [1, 2, 3, 4, 5] as const;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test('every pattern grid has exactly one right option, and it is the answer', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const g = generateGrid(makeRng(seed * 10 + level), level);
      assert.deepEqual(solveGrid(g.spec, g.options), [g.answer], `level ${level} seed ${seed}`);
    }
  }
});

test('grid options are eight different pictures', () => {
  for (const seed of SEEDS.slice(0, 100)) {
    const g = generateGrid(makeRng(seed), 3);
    assert.equal(g.options.length, 8);
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) assert.ok(!sameCell(g.options[i], g.options[j]));
  }
});

test('the answer can sit in any of the eight places', () => {
  const counts = new Array(8).fill(0);
  for (const seed of SEEDS) counts[generateGrid(makeRng(seed), 2).answer]++;
  for (const n of counts) assert.ok(n >= 10, `counts ${counts.join(',')}`);
});

test('the answer cannot be found from the options alone', () => {
  let giveaways = 0;
  for (const seed of SEEDS) {
    const g = generateGrid(makeRng(seed), 4);
    const totals = g.options.map((o) => g.options.reduce((sum, other) => sum + cellDistance(o, other), 0));
    const best = Math.min(...totals);
    if (totals[g.answer] === best && totals.filter((t) => t === best).length === 1) giveaways++;
  }
  assert.ok(giveaways <= 90, `${giveaways} of 300 give the answer away`);
});

test('grid difficulty rises with level and stays in range', () => {
  const mean = (level: 1 | 2 | 3 | 4 | 5) => {
    const bs = SEEDS.slice(0, 100).map((s) => generateGrid(makeRng(s), level).b);
    for (const b of bs) assert.ok(b >= -2.5 && b <= 2.5);
    return bs.reduce((a, b) => a + b, 0) / bs.length;
  };
  assert.ok(mean(1) < mean(3));
  assert.ok(mean(3) < mean(5));
});

test('the same seed gives the same grid', () => {
  assert.deepEqual(generateGrid(makeRng(42), 4), generateGrid(makeRng(42), 4));
});

test('every odd-one-out has exactly one figure that breaks the rule', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const o = generateOdd(makeRng(seed * 10 + level), level);
      assert.equal(o.spec.figures.length, 5);
      assert.deepEqual(solveOdd(o.spec.figures), [o.answer], `level ${level} seed ${seed}`);
    }
  }
});
