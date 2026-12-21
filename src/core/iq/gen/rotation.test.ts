import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { generateRotation, isMirrorOf, solveRotation, visibleShares } from './rotation.ts';

const LEVELS = [1, 2, 3, 4, 5] as const;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test('exactly one option is the same shape turned', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const r = generateRotation(makeRng(seed * 10 + level), level);
      assert.equal(r.options.length, 4);
      assert.deepEqual(solveRotation(r.spec, r.options), [r.answer], `level ${level} seed ${seed}`);
    }
  }
});

test('every rotation puzzle has a mirror image among the wrong options', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS.slice(0, 100)) {
      const r = generateRotation(makeRng(seed * 10 + level), level);
      const mirrors = r.options.filter((o, i) => i !== r.answer && isMirrorOf(o.blocks, r.spec.target));
      assert.ok(mirrors.length >= 1, `level ${level} seed ${seed}`);
    }
  }
});

test('level 1 is flat with 4 or 5 squares, higher levels are 3D with 5 to 8 cubes', () => {
  for (const seed of SEEDS.slice(0, 100)) {
    const flat = generateRotation(makeRng(seed), 1);
    assert.ok(flat.spec.target.every((b) => b[2] === 0));
    assert.ok(flat.spec.target.length >= 4 && flat.spec.target.length <= 5);
    for (const level of [3, 4, 5] as const) {
      const solid = generateRotation(makeRng(seed + 1000), level);
      assert.ok(solid.spec.target.some((b) => b[2] !== 0), `level ${level} seed ${seed} is flat`);
      assert.ok(solid.spec.target.length >= 5 && solid.spec.target.length <= 8);
    }
  }
});

test('the shown option is never the very same picture as the target', () => {
  for (const seed of SEEDS.slice(0, 100)) {
    const r = generateRotation(makeRng(seed), 3);
    const key = (bs: number[][]) => JSON.stringify([...bs].map((b) => b.join(',')).sort());
    assert.notEqual(key(r.options[r.answer].blocks), key(r.spec.target));
  }
});

test('rotation difficulty rises with level', () => {
  const mean = (level: 1 | 2 | 3 | 4 | 5) => SEEDS.slice(0, 50).map((s) => generateRotation(makeRng(s), level).b).reduce((a, b) => a + b, 0) / 50;
  assert.ok(mean(1) < mean(3) && mean(3) < mean(5));
});

test('a cube boxed in on its right, front and top counts as hidden', () => {
  // The middle cube has neighbours on all three sides the drawing shows.
  const blocks: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [0, -1, 0], [0, 0, 1]];
  assert.equal(visibleShares(blocks)[0], 0);
  assert.equal(visibleShares([[0, 0, 0], [1, 0, 0]])[0], 2 / 3);
});

test('no cube is hidden in any 3D rotation picture', () => {
  for (const level of [3, 4, 5] as const) {
    for (const seed of SEEDS) {
      const r = generateRotation(makeRng(seed * 10 + level), level);
      for (const shape of [r.spec.target, ...r.options.map((o) => o.blocks)]) {
        assert.ok(Math.min(...visibleShares(shape)) >= 0.15, `level ${level} seed ${seed}`);
      }
    }
  }
});
