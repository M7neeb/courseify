import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateBalance, solveBalance, solveWeights } from './balance.ts';

const LEVELS = [1, 2, 3, 4, 5] as const;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test('every balance puzzle has exactly one right option', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const p = generateBalance(makeRng(seed * 10 + level), level);
      assert.deepEqual(solveBalance(p.spec, p.options), [p.answer], `level ${level} seed ${seed}`);
      assert.equal(p.options.length, 5);
      assert.equal(new Set(p.options).size, 5);
      for (const o of p.options) assert.ok(Number.isInteger(o) && o > 0);
    }
  }
});

test('the scales fix each weight to one whole number from 1 to 9', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS.slice(0, 100)) {
      const p = generateBalance(makeRng(seed * 10 + level), level);
      const w = solveWeights(p.spec.given);
      assert.ok(w, `level ${level} seed ${seed} has no unique solution`);
      for (const v of Object.values(w)) assert.ok(Number.isInteger(v) && v >= 1 && v <= 9, `${v}`);
    }
  }
});

test('an underdetermined set of scales has no unique solution', () => {
  assert.equal(solveWeights([{ left: { square: 1, triangle: 1 }, right: { circle: 5 } }]), null);
});

test('balance difficulty rises with level and stays in range', () => {
  const mean = (level: 1 | 2 | 3 | 4 | 5) => {
    const bs = SEEDS.slice(0, 50).map((s) => generateBalance(makeRng(s), level).b);
    for (const b of bs) assert.ok(b >= -2.5 && b <= 2.5);
    return bs.reduce((a, b) => a + b, 0) / bs.length;
  };
  assert.ok(mean(1) < mean(3) && mean(3) < mean(5));
});
