import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateTest, pCorrect, standouts, type Answer, toDisplay, labelFor, rangeShape } from './score.ts';
import type { IqPart, IrtParams, ItemType } from './types.ts';

const close = (actual: number, expected: number, tol: number) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} is not within ${tol} of ${expected}`);

/** Puzzles take turns between three kinds, as in the test. */
const KINDS: ItemType[] = ['grid', 'steps', 'overlay'];
const kindOf = (i: number) => KINDS[i % 3]!;
const ALL_KINDS: ItemType[] = ['grid', 'odd', 'series', 'balance', 'rotation', 'cubeNet', 'overlay', 'steps', 'numberGrid', 'fold', 'analogy', 'vocab', 'digitSpan', 'spatialSpan', 'letterNumber'];
const item = (b: number, c = 0): IrtParams => ({ a: 1.3, b, c });
/** One part on its own is a test of a single skill. */
const estimateAbility = (reasoning: Answer[]) => estimateTest({ reasoning }).overall;
const spread = (n: number) => Array.from({ length: n }, (_, i) => -2 + (4 * i) / (n - 1));

test('the chance of a right answer follows the 3PL curve', () => {
  close(pCorrect(0, { a: 1.3, b: 0, c: 0.2 }), 0.6, 1e-9);
  close(pCorrect(10, { a: 1.3, b: 0, c: 0.2 }), 1, 1e-4);
  close(pCorrect(-10, { a: 1.3, b: 0, c: 0.2 }), 0.2, 1e-4);
});

test('with no answers the estimate is the prior', () => {
  const est = estimateAbility([]);
  close(est.theta, 0, 0.01);
  close(est.se, 1, 0.01);
});

test('all right or all wrong still gives a finite estimate', () => {
  const right = estimateAbility(spread(11).map((b, i) => ({ kind: kindOf(i), irt: item(b), correct: true })));
  const wrong = estimateAbility(spread(11).map((b, i) => ({ kind: kindOf(i), irt: item(b), correct: false })));
  assert.ok(Number.isFinite(right.theta) && right.theta > 1.5);
  assert.ok(Number.isFinite(wrong.theta) && wrong.theta < -1.5);
});

test('flipping every answer on symmetric items mirrors the estimate', () => {
  const bs = spread(11);
  const pattern = bs.map((b) => b < 0.3);
  const a = estimateAbility(bs.map((b, i) => ({ kind: kindOf(i), irt: item(b), correct: pattern[i] })));
  const mirrored = estimateAbility(bs.map((b, i) => ({ kind: kindOf(i), irt: item(-b), correct: !pattern[i] })));
  assert.ok(Math.abs(a.theta) < 2);
  // Not exactly, because even an easy puzzle allows for a slip.
  close(a.theta, -mirrored.theta, 0.1);
});

test('more answers give a smaller standard error', () => {
  const answers = (n: number) => spread(n).map((b, i) => ({ kind: kindOf(i), irt: item(b, 0.2), correct: b < 0 }));
  assert.ok(estimateAbility(answers(55)).se < estimateAbility(answers(11)).se);
});

test('the display turns theta into an IQ with a range and a percentile', () => {
  const d = toDisplay({ theta: 0.8, se: 0.4 });
  assert.equal(d.iq, 112);
  assert.equal(d.low, 100);
  assert.equal(d.high, 124);
  assert.equal(d.percentile, 79);
  assert.equal(d.label, 'highAverage');
  assert.equal(d.shown, '112');
});

test('extreme scores are capped', () => {
  assert.equal(toDisplay({ theta: 3, se: 0.5 }).shown, 'above 140');
  const low = toDisplay({ theta: -2.5, se: 0.5 });
  assert.equal(low.shown, 'below 70');
  assert.equal(low.label, 'belowRange');
});

test('label bands follow the WAIS-5 style', () => {
  assert.equal(labelFor(130), 'extremelyHigh');
  assert.equal(labelFor(129), 'veryHigh');
  assert.equal(labelFor(120), 'veryHigh');
  assert.equal(labelFor(119), 'highAverage');
  assert.equal(labelFor(110), 'highAverage');
  assert.equal(labelFor(109), 'average');
  assert.equal(labelFor(90), 'average');
  assert.equal(labelFor(89), 'lowAverage');
  assert.equal(labelFor(80), 'lowAverage');
  assert.equal(labelFor(79), 'veryLow');
  assert.equal(labelFor(70), 'veryLow');
  assert.equal(labelFor(69), 'belowRange');
});

test('the range names no number the test cannot measure', () => {
  const d = (low: number, high: number) => ({ iq: 100, low, high, shown: '', percentile: 50, label: 'average' as const });
  assert.deepEqual(rangeShape(d(95, 112)), { key: 'range', low: 95, high: 112 });
  assert.deepEqual(rangeShape(d(128, 151)), { key: 'rangeUp', low: 128 });
  assert.deepEqual(rangeShape(d(143, 160)), { key: 'rangeUp', low: 140 });
  assert.deepEqual(rangeShape(d(52, 74)), { key: 'rangeDown', high: 74 });
  assert.deepEqual(rangeShape(d(44, 66)), { key: 'rangeDown', high: 70 });
  assert.deepEqual(rangeShape(d(66, 143)), { key: 'range', low: 70, high: 140 });
});

const PARTS: IqPart[] = ['reasoning', 'numbers', 'spatial', 'memory', 'words'];
const same = (right: (b: number) => boolean): Answer[] => spread(12).map((b, i) => ({ kind: kindOf(i), irt: item(b, 0.2), correct: right(b) }));

test('one part alone gives the same score as a part and as the whole test', () => {
  const est = estimateTest({ spatial: same((b) => b < 0.5) });
  close(est.overall.theta, est.parts.spatial!.theta, 1e-9);
  close(est.overall.se, est.parts.spatial!.se, 1e-9);
});

test('five parts are not as sure as sixty answers to one skill would be', () => {
  const answers = same((b) => b < 0);
  const five = estimateTest(Object.fromEntries(PARTS.map((p) => [p, answers])));
  const one = estimateAbility(PARTS.flatMap((_, p) => answers.map((x, i) => ({ ...x, kind: ALL_KINDS[p * 3 + (i % 3)]! }))));
  assert.ok(five.overall.se > one.se * 1.15, `${five.overall.se} ${one.se}`);
  for (const p of PARTS) assert.ok(five.parts[p]!.se > five.overall.se);
});

test('a part leans on the others, and a clear gap stands out', () => {
  const strong = same(() => true);
  const weak = same((b) => b < -1.5);
  const est = estimateTest({ reasoning: strong, numbers: strong, spatial: strong, memory: strong, words: weak });
  assert.ok(est.parts.words!.theta > estimateTest({ words: weak }).parts.words!.theta);
  assert.deepEqual(standouts(est).weaker, ['words']);
  close(PARTS.reduce((s, p) => s + est.gaps[p]!.theta, 0), 0, 1e-9);
  const even = estimateTest(Object.fromEntries(PARTS.map((p) => [p, same((b) => b < 0)])));
  assert.deepEqual(standouts(even), { stronger: [], weaker: [] });
  assert.deepEqual(standouts(estimateTest({ words: strong })), { stronger: [], weaker: [] });
});

test('answers of one kind prove less than the same answers across three kinds', () => {
  const mixed = spread(12).map((b, i) => ({ kind: kindOf(i), irt: item(b, 0.2), correct: b < 0.5 }));
  const single = mixed.map((x) => ({ ...x, kind: 'grid' as const }));
  assert.ok(estimateAbility(single).se > estimateAbility(mixed).se * 1.05);
});

test('one slip on a very easy puzzle barely moves a high score', () => {
  const good = spread(12).map((b, i) => ({ kind: kindOf(i), irt: item(b), correct: true }));
  const slipped = good.map((x, i) => (i === 0 ? { ...x, correct: false } : x));
  assert.ok(estimateAbility(good).theta - estimateAbility(slipped).theta < 0.4);
});
