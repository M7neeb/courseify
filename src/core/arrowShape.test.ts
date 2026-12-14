import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrowOutline, ARROW } from './arrowShape.ts';

const pts = (d: string) => d.replace(/[MZ]/g, '').trim().split(/\s*L\s*/).map((p) => p.trim().split(/\s+/).map(Number));

test('a straight arrow is one closed shape: shaft, head, back along the shaft', () => {
  const d = arrowOutline({ col: 4, row: 6 }, { col: 4, row: 4 });
  assert.match(d, /^M.*Z$/);
  const p = pts(d);
  assert.equal(p.length, 7);
  // The tip sits on the target square's centre line, pointing up.
  const tip = p.reduce((a, b) => (b[1] < a[1] ? b : a));
  assert.deepEqual(tip.map((n) => +n.toFixed(3)), [4.5, +(4.5 - ARROW.tipPast).toFixed(3)]);
  // The shaft is the set width.
  const xs = p.map((q) => q[0]);
  assert.ok(xs.some((x) => Math.abs(x - (4.5 - ARROW.shaft / 2)) < 1e-9));
  assert.ok(xs.some((x) => Math.abs(x - (4.5 - ARROW.head / 2)) < 1e-9));
});

test('a knight jump bends once, the long leg first, with square corners', () => {
  // g1 to f3 in board units (white at the bottom): long leg up two, then one to the left.
  const p = pts(arrowOutline({ col: 6, row: 7 }, { col: 5, row: 5 }));
  assert.equal(p.length, 9);
  // Every edge is either horizontal or vertical, apart from the two sides of the head.
  const slanted = p.filter((q, i) => {
    const n = p[(i + 1) % p.length];
    return Math.abs(q[0] - n[0]) > 1e-9 && Math.abs(q[1] - n[1]) > 1e-9;
  });
  assert.equal(slanted.length, 2);
  // The bend is on the start file, on the target rank: its outer corner is top right.
  assert.ok(p.some((q) => Math.abs(q[0] - (6.5 + ARROW.shaft / 2)) < 1e-9 && Math.abs(q[1] - (5.5 - ARROW.shaft / 2)) < 1e-9));
});

test('the same square gives no arrow', () => {
  assert.equal(arrowOutline({ col: 2, row: 2 }, { col: 2, row: 2 }), '');
});
