import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../rng.ts';
import { MARKS, foldNet, generateCubeNet, solveCubeNet } from './cubeNet.ts';

const LEVELS = [1, 2, 3, 4, 5] as const;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

test('exactly one cube can be folded from the net', () => {
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const c = generateCubeNet(makeRng(seed * 10 + level), level);
      assert.equal(c.options.length, 4);
      assert.deepEqual(solveCubeNet(c.spec.net, c.options), [c.answer], `level ${level} seed ${seed}`);
    }
  }
});

test('every net folds into a cube and uses six different one-way marks', () => {
  const shapes = new Set<string>();
  for (const level of LEVELS) {
    for (const seed of SEEDS) {
      const { net } = generateCubeNet(makeRng(seed * 10 + level), level).spec;
      assert.equal(net.length, 6);
      assert.ok(foldNet(net), `level ${level} seed ${seed} does not fold`);
      assert.equal(new Set(net.map((f) => f.mark)).size, 6);
      for (const f of net) assert.ok(MARKS.includes(f.mark));
      const minR = Math.min(...net.map((f) => f.at[0]));
      const minC = Math.min(...net.map((f) => f.at[1]));
      shapes.add(net.map((f) => `${f.at[0] - minR},${f.at[1] - minC}`).sort().join(' '));
    }
  }
  // Different nets turn up, not one shape over and over.
  assert.ok(shapes.size >= 8, `${shapes.size} net shapes`);
});

test('a strip of six squares does not fold into a cube', () => {
  const strip = [0, 1, 2, 3, 4, 5].map((c, i) => ({ at: [0, c] as [number, number], mark: MARKS[i], turn: 0 as const }));
  assert.equal(foldNet(strip), null);
});

test('cube difficulty rises with level', () => {
  const mean = (level: 1 | 2 | 3 | 4 | 5) => SEEDS.slice(0, 50).map((s) => generateCubeNet(makeRng(s), level).b).reduce((a, b) => a + b, 0) / 50;
  assert.ok(mean(1) < mean(3) && mean(3) < mean(5));
});

test('folding matches paper: flaps below and right of the top become front and right', () => {
  // A cross: the top face in the middle, flaps folded away from the viewer.
  const net = [
    { at: [1, 1] as [number, number], mark: 'dot' as const, turn: 0 as const },
    { at: [2, 1] as [number, number], mark: 'arrow' as const, turn: 0 as const },
    { at: [1, 2] as [number, number], mark: 'flag' as const, turn: 0 as const },
    { at: [0, 1] as [number, number], mark: 'half' as const, turn: 0 as const },
    { at: [1, 0] as [number, number], mark: 'bar' as const, turn: 0 as const },
    { at: [3, 1] as [number, number], mark: 'corner' as const, turn: 0 as const }
  ];
  // Unturned: the arrow below the top points up at the hinge, so on the front it points up; the
  // flag on the right flap points to the back, which on the right face is screen-right.
  const seen = { top: { mark: 'dot' as const, turn: 0 as const }, front: { mark: 'arrow' as const, turn: 0 as const }, right: { mark: 'flag' as const, turn: 90 as const } };
  assert.deepEqual(solveCubeNet(net, [seen]), [0]);
  const mirrored = { ...seen, right: { mark: 'flag' as const, turn: 270 as const } };
  assert.deepEqual(solveCubeNet(net, [mirrored]), []);
});
