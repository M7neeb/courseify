import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateSeries, solveSeries } from './series.ts';

const LEVELS = [1, 2, 3, 4, 5] as const;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test('every series has exactly one option that continues it', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const s = generateSeries(makeRng(seed * 10 + level), level);
      assert.deepEqual(solveSeries(s.spec.terms, s.options), [s.answer], `level ${level} seed ${seed}: ${s.spec.terms.join(',')}`);
    }
  }
});

test('series show five different options of the right kind', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const s = generateSeries(makeRng(seed * 10 + level), level);
      assert.equal(s.options.length, 5);
      assert.equal(new Set(s.options.map(String)).size, 5);
      for (const v of [...s.spec.terms, ...s.options]) {
        if (typeof v === 'number') assert.ok(Number.isInteger(v) && Math.abs(v) <= 999, `${v}`);
        else assert.match(v, /^[A-Z]$/);
      }
      const letters = typeof s.spec.terms[0] === 'string';
      for (const v of [...s.spec.terms, ...s.options]) assert.equal(typeof v === 'string', letters);
    }
  }
});

test('series difficulty rises with level and stays in range', () => {
  const mean = (level: 1 | 2 | 3 | 4 | 5) => {
    const bs = SEEDS.map((s) => generateSeries(makeRng(s), level).b);
    for (const b of bs) assert.ok(b >= -2.5 && b <= 2.5);
    return bs.reduce((a, b) => a + b, 0) / bs.length;
  };
  assert.ok(mean(1) < mean(2) && mean(2) < mean(3) && mean(3) < mean(4) && mean(4) < mean(5));
});

test('the solver knows the usual rules', () => {
  assert.deepEqual(solveSeries([2, 4, 6, 8, 10, 12], [13, 14, 15, 16, 18]), [1]);
  assert.deepEqual(solveSeries([3, 6, 12, 24, 48, 96], [120, 144, 192, 100, 97]), [2]);
  assert.deepEqual(solveSeries([1, 2, 3, 5, 8, 13], [18, 20, 21, 26, 14]), [2]);
  assert.deepEqual(solveSeries(['A', 'C', 'E', 'G', 'I', 'K'], ['L', 'M', 'N', 'O', 'P']), [1]);
});
