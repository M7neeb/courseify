import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marksOf, zerosOf } from './look.ts';
import { asFraction, calculate, tidy, valueText } from './pad.ts';

const c = (line: string, over: Partial<{ degrees: boolean; last: number; lang: string }> = {}) => calculate(line, { degrees: true, last: 0, lang: 'de', ...over });
const v = (line: string, over = {}) => tidy(c(line, over)?.value ?? NaN);

test('sums as they are typed on a phone', () => {
  for (const [line, value] of [
    ['3+4*2', 11], ['7,5 · 2', 15], ['(3+4)·2', 14], ['2^10', 1024], ['√(16)', 4], ['√16+9', 13], ['200·19%', 38], ['(50+50)%', 1], ['5%', 0.05],
    ['sin(30)', 0.5], ['tan(45)', 1], ['asin(1)', 90], ['cos(60)·2', 1], ['2π', tidy(2 * Math.PI)], ['3²+4²', 25], ['-3^2', -9], ['10:4', 2.5], ['6÷3', 2], ['1/3+1/6', 0.5], ['0,1+0,2', 0.3], ['5·10^3', 5000], ['lg(1000)', 3], ['ln(e)', 1], ['2(3+1)', 8], [',5+1', 1.5]
  ] as const) assert.equal(v(line), value, line);
  assert.equal(v('sin(30)', { degrees: false }), tidy(Math.sin(30)));
  assert.equal(v('Ans·2', { last: 21 }), 42);
  for (const bad of ['', '3+', '(3', '3..4', 'abc', '√(-1)', '0/0']) assert.equal(c(bad), null, bad);
  assert.equal(c('1/0')!.value, Infinity);
  assert.match(c('1,5/2')!.tex, /\\frac\{1\{,\}5\}\{2\}/);
  assert.match(c('sin(30)')!.tex, /\\sin/);
});

test('values are written for people, and fractions are found only where there is one', () => {
  assert.equal(valueText(0.1 + 0.2, 'de'), '0,3');
  assert.equal(valueText(1234567.5, 'de'), '1234567,5');
  assert.equal(valueText(2 / 3, 'en'), '0.66666666667');
  assert.equal(valueText(1e15, 'de'), '1 · 10^15');
  assert.equal(valueText(-0, 'de'), '0');
  assert.deepEqual(asFraction(0.75), { n: 3, d: 4 });
  assert.deepEqual(asFraction(-2 / 3), { n: -2, d: 3 });
  assert.deepEqual(asFraction(1 / 3 + 1 / 7), { n: 10, d: 21 });
  assert.equal(asFraction(5), null);
  assert.equal(asFraction(Math.PI), null);
  assert.equal(asFraction(Math.SQRT2), null);
  for (let n = 1; n < 60; n++) for (let d = 2; d < 60; d++) {
    const f = asFraction(n / d);
    if (n % d) assert.ok(f && Math.abs(f.n / f.d - n / d) < 1e-12 && f.d <= d, `${n}/${d}`);
  }
});

test('the plotter finds zeros, turns and meeting points, and no false ones at poles', () => {
  const near = (got: number[], want: number[], what: string) => {
    assert.equal(got.length, want.length, `${what}: ${got}`);
    want.forEach((w, i) => assert.ok(Math.abs(got[i]! - w) < 1e-6, `${what}: ${got}`));
  };
  near(zerosOf((x) => x * x - 4, -10, 10), [-2, 2], 'x²-4');
  near(zerosOf((x) => (x - 1) ** 2, -10, 10), [1], 'touching');
  near(zerosOf((x) => x ** 3, -10, 10), [0], 'x³');
  near(zerosOf((x) => 1 / x, -10, 10), [], '1/x');
  near(zerosOf(Math.tan, -4, 4), [-Math.PI, 0, Math.PI], 'tan');
  near(zerosOf((x) => x * x + 1, -10, 10), [], 'none');
  near(zerosOf(Math.sqrt, -5, 5).filter((x) => x > 1e-3), [], 'sqrt');
  near(zerosOf((x) => 2 ** x - 8, -10, 10), [3], '2^x');
  near(zerosOf((x) => x, -10, 10), [0], 'x');

  const marks = marksOf([(x) => x ** 3 - 3 * x * x + 2, (x) => x - 1], -5, 5);
  const of = (kind: string, i = 0) => marks.filter((m) => m.kind === kind && m.of === i).map((m) => [m.x, m.y]);
  assert.deepEqual(of('max'), [[0, 2]]);
  assert.deepEqual(of('min'), [[2, -2]]);
  assert.deepEqual(of('start'), [[0, 2]]);
  assert.deepEqual(of('zero', 1), [[1, 0]]);
  assert.deepEqual(of('meet').map(([x]) => x), [-1, 1, 3]);
  assert.deepEqual(marksOf([() => 0], -5, 5).filter((m) => m.kind === 'zero'), []);
  assert.deepEqual(marksOf([(x) => x, (x) => x], -5, 5).filter((m) => m.kind === 'meet'), []);
  assert.deepEqual(marksOf([(x) => 1 / (x * x)], -5, 5).filter((m) => m.kind === 'max'), []);
  assert.equal(marksOf([Math.sin], -50, 50).filter((m) => m.kind === 'zero').length, 6);
});
