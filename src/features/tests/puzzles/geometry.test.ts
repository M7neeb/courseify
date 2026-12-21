import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockFaces, faceMatrix, MARK_POLYGONS, project, shapePoints, turnPoints } from './geometry.ts';

test('a lone cube shows its top, right and front faces', () => {
  const faces = blockFaces([[0, 0, 0]]);
  assert.deepEqual(faces.map((f) => f.side).sort(), ['front', 'right', 'top']);
});

test('faces covered by a neighbour are left out', () => {
  // A cube on top hides the lower cube's top face.
  const faces = blockFaces([[0, 0, 0], [0, 0, 1]]);
  assert.equal(faces.filter((f) => f.side === 'top').length, 1);
  assert.equal(faces.length, 5);
});

test('cubes nearer the viewer are drawn later', () => {
  // The viewer sits at front-right-above: (1, -1, 1) is in front of the origin cube.
  const faces = blockFaces([[1, -1, 1], [0, 0, 0]]);
  const firstNear = faces.findIndex((f) => f.block.join() === '1,-1,1');
  const lastFar = faces.map((f) => f.block.join()).lastIndexOf('0,0,0');
  assert.ok(lastFar < firstNear);
});

test('the projection keeps up as up and right as right', () => {
  const [x0, y0] = project([0, 0, 0]);
  const [x1] = project([1, 0, 0]);
  const [, y2] = project([0, 0, 1]);
  assert.ok(x1 > x0);
  assert.ok(y2 < y0);
});

test('cube faces are drawn without mirroring, the mark\'s up pointing up on the sides', () => {
  for (const side of ['top', 'front', 'right'] as const) {
    const [a, b, c, d] = faceMatrix(side, 1);
    assert.ok(a * d - b * c > 0, side);
  }
  for (const side of ['front', 'right'] as const) {
    const [, , c, d] = faceMatrix(side, 1);
    // Local "down" (0, 1) lands lower on screen and does not lean sideways.
    assert.ok(d > 0 && Math.abs(c) < 1e-9, side);
  }
});

test('every cube mark looks different in each of its four turns', () => {
  for (const [mark, polys] of Object.entries(MARK_POLYGONS)) {
    const looks = new Set([0, 90, 180, 270].map((turn) => turnPoints(polys, turn).flat().map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).sort().join(' ')));
    assert.equal(looks.size, 4, mark);
  }
});

test('a diamond is a square turned by 45 degrees', () => {
  const round = (pts: [number, number][]) => pts.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).sort().join(' ');
  assert.equal(round(shapePoints('diamond', 20)), round(turnPoints([shapePoints('square', 20)], 45, [0, 0])[0]));
});
