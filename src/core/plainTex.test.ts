import { test } from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { texFrom } from './plainTex.ts';

const clean = (s: string) => texFrom(s).replace(/\s+/g, ' ').replace(/ (?=[_^}])/g, '').trim();

test('formulas typed as they are said', () => {
  const pairs: [string, string][] = [
    ['U = R * I', 'U = R \\cdot I'],
    ['I = U / R', 'I = \\frac{U}{R}'],
    ['Rges = R1 + R2', 'R_{\\mathrm{ges}} = R_{1} + R_{2}'],
    ['P = U^2 / R', 'P = \\frac{U^{2}}{R}'],
    ['P = U²/R', 'P = \\frac{U^{2}}{R}'],
    ['m = (y2 - y1) / (x2 - x1)', 'm = \\frac{y_{2} - y_{1}}{x_{2} - x_{1}}'],
    ['c = sqrt(a^2 + b^2)', 'c = \\sqrt{a^{2} + b^{2}}'],
    ['A = π * r²', 'A = \\pi \\cdot r^{2}'],
    ['U = 230 V', 'U = 230 \\,\\mathrm{V}'],
    ['x = 3,5 * 10^-3', 'x = 3{,}5 \\cdot 10^{-3}'],
    ['f(x) = 2x + 1', 'f \\left(x\\right) = 2 x + 1'],
    ['\\frac{1}{2}', '\\frac{1}{2}'],
    ['Leistung = Arbeit / Zeit', '\\text{Leistung} = \\frac{\\text{Arbeit}}{\\text{Zeit}}']
  ];
  for (const [from, to] of pairs) assert.equal(clean(from), to, from);
});

test('anything typed can be drawn', () => {
  for (const s of ['x1,2 = -p/2 ± sqrt((p/2)^2 - q)', 'P = √3 * U * I * cos(φ)', 'ΔU = 2*l*I / (κ*A)', 'a) b (', '100 % = 1', 'K = 5 € + 3_', 'n = 2^(32-p) - 2', 'U_ges = U_1 + U_{2}', 'x^', '/', 'a / b / c', '((a+b)/(c))^2', 'sin 30° = 0,5', 'R -> ∞', '(a) + (b) / 2', '{ }', '#', 'x <= 3', '']) {
    assert.doesNotThrow(() => katex.renderToString(texFrom(s), { throwOnError: true, strict: false }), `${s}  ->  ${texFrom(s)}`);
  }
});

test('a power with braces is TeX already', () => {
  assert.equal(texFrom('x^{2} - 6x + 5 = 0'), 'x^{2} - 6x + 5 = 0');
});
