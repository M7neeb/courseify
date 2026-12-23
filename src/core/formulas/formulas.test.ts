import { test } from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { compile } from '../expr.ts';
import { DRILL_SHELVES } from '../places.ts';
import { formulaTex, mainOf, readTyped, solve, waysOf, workingTex, unitTex } from './formula.ts';
import { formulasFor, relatedTo, searchFormulas, shelfOf } from './find.ts';
import { FORMULAS } from './list.ts';
import { fittingUnit, showNumber, UNITS } from './units.ts';

const by = (id: string) => FORMULAS.find((f) => f.id === id)!;

test('every rearrangement gives back the number that went in', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const f of FORMULAS) {
    const names = Object.keys(f.vars);
    const main = mainOf(f);
    let tried = 0;
    for (let i = 0; i < 400 && tried < 25; i++) {
      const start = Object.fromEntries(names.filter((n) => n !== main).map((n) => [n, 0.2 + rnd() * 6]));
      for (const value of solve(f, main, start)) {
        const all: Record<string, number> = { ...start, [main]: value };
        if (Math.abs(value) < 1e-6 || Math.abs(value) > 1e9) continue;
        tried++;
        for (const name of Object.keys(f.is)) {
          const { [name]: want, ...rest } = all;
          const found = solve(f, name, rest);
          assert.ok(found.some((x) => Math.abs(x - want!) <= 1e-6 * Math.max(1, Math.abs(want!))), `${f.id}: ${name} = ${waysOf(f, name).join(' | ')} gives ${found}, not ${want}`);
        }
      }
    }
    assert.ok(tried >= 10, `${f.id} was not calculated`);
  }
});

test('solutions of the equations solve them', () => {
  assert.deepEqual(solve(by('pq'), 'x', { p: -5, q: 6 }), [3, 2]);
  assert.deepEqual(solve(by('pq'), 'x', { p: 2, q: 5 }), []);
  assert.deepEqual(solve(by('pq'), 'x', { p: -4, q: 4 }), [2]);
  assert.deepEqual(solve(by('abc'), 'x', { a: 2, b: -4, c: -6 }), [3, -1]);
});

test('known results from the textbook', () => {
  const near = (id: string, name: string, values: Record<string, number>, want: number, off = 0.005) => {
    const got = solve(by(id), name, values)[0]!;
    assert.ok(Math.abs(got - want) <= off * Math.abs(want), `${id}: ${got}, not ${want}`);
  };
  near('ohm', 'I', { U: 230, R: 46 }, 5);
  near('parallel', 'R', { R1: 100, R2: 150 }, 60);
  near('parallel-3', 'R', { R1: 20, R2: 30, R3: 60 }, 10);
  near('wire', 'R', { rho: 0.0178, l: 100, A: 1.5 }, 1.187);
  near('drop', 'dU', { l: 25, I: 16, cosphi: 1, kappa: 56, A: 2.5 }, 5.714);
  near('drop-3', 'dU', { l: 40, I: 32, cosphi: 0.85, kappa: 56, A: 6 }, 5.609);
  near('peak', 'up', { U: 230 }, 325.3);
  near('xc', 'XC', { f: 50, C: 10e-6 }, 318.3);
  near('real-power-3', 'P', { U: 400, I: 10, cosphi: 0.8 }, 5542.6);
  near('hosts', 'H', { p: 26 }, 62);
  near('subnets', 'S', { neu: 27, alt: 24 }, 8);
  near('transfer', 't', { D: 700, r: 50 }, 112);
  near('image', 'S', { B: 1920, H: 1080, c: 24 }, 6220800);
  near('audio', 'S', { fa: 44100, b: 16, k: 2, t: 60 }, 10584000);
  near('sine', 'alpha', { a: 3, c: 6 }, 30);
  near('growth', 'n', { N: 2000, N0: 1000, p: 7 }, 10.24);
  near('sphere', 'V', { r: 3 }, 113.1);
  near('kinetic', 'E', { m: 1000, v: 50 / 3.6 }, 96451);
  near('interest', 'Z', { K: 5000, p: 6, t: 90 }, 75);
  near('order', 'x', { M: 3600, Kb: 50, p: 10, L: 25 }, 379.5);
  near('vat', 'N', { B: 119, s: 19 }, 100);
});

test('every formula is complete: names, units, drills, and TeX that can be drawn', () => {
  assert.equal(new Set(FORMULAS.map((f) => f.id)).size, FORMULAS.length);
  assert.ok(FORMULAS.length >= 100, String(FORMULAS.length));
  const drills = Object.values(DRILL_SHELVES).flat();
  const draw = (tex: string) => katex.renderToString(tex, { throwOnError: true, strict: false });
  for (const f of FORMULAS) {
    assert.ok(f.de && f.en, f.id);
    if (f.drill) assert.ok(drills.includes(f.drill), `${f.id}: ${f.drill}`);
    for (const [name, v] of Object.entries(f.vars)) assert.ok(v.de && v.en && UNITS[v.unit], `${f.id}.${name}`);
    for (const name of Object.keys(f.is)) {
      for (const way of waysOf(f, name)) assert.doesNotThrow(() => compile(way, Object.keys(f.vars)), `${f.id}.${name}`);
      draw(formulaTex(f, name, 'de'));
      const typed = Object.fromEntries(Object.entries(f.vars).filter(([n]) => n !== name).map(([n, v]) => [n, { value: 2.5, unit: UNITS[v.unit].at(-1)!.id }]));
      const way = workingTex(f, name, typed, 'de');
      for (const line of [...way.given, way.formula, ...way.put, ...way.result]) {
        draw(line);
        assert.ok(!/NaN|undefined|Infinity/.test(line), line);
      }
    }
  }
  for (const units of Object.values(UNITS)) for (const u of units) draw(`1${unitTex(u.id)}`);
});

test('the written way: units are turned into the ones of the formula first', () => {
  const way = workingTex(by('ohm'), 'I', { U: { value: 12, unit: 'V' }, R: { value: 4.7, unit: 'kΩ' } }, 'de');
  assert.deepEqual(way.given, ['U = 12\\,\\mathrm{V}', 'R = 4{,}7\\,\\mathrm{k\\Omega } = 4700\\,\\mathrm{\\Omega }']);
  assert.equal(way.formula, 'I = \\frac{U}{R}');
  assert.deepEqual(way.put, ['I = \\frac{12\\,\\mathrm{V}}{4700\\,\\mathrm{\\Omega }}']);
  assert.deepEqual(way.result, ['I = 0{,}0025532\\,\\mathrm{A}']);
  const root = workingTex(by('power-i'), 'P', { I: { value: 2, unit: 'A' }, R: { value: 5, unit: 'Ω' } }, 'en');
  assert.deepEqual(root.put, ['P = \\left(2\\,\\mathrm{A}\\right)^{2} \\cdot 5\\,\\mathrm{\\Omega }']);
});

test('two solutions are one formula with plus-minus', () => {
  assert.equal(formulaTex(by('pq'), 'x', 'de'), 'x_{1,2} = -\\frac{p}{2} \\pm \\sqrt{\\left(\\frac{p}{2}\\right)^{2} - q}');
  for (const f of FORMULAS) for (const name of Object.keys(f.is)) if (waysOf(f, name).length > 1) assert.match(formulaTex(f, name, 'en'), /_\{1,2\} = .*\\pm/, f.id);
});

test('results are named in the unit a person would use', () => {
  assert.deepEqual([fittingUnit('A', 0.0035).id, fittingUnit('A', 5).id, fittingUnit('Ω', 47000).id, fittingUnit('F', 4.7e-6).id, fittingUnit('Byte', 6220800).id], ['mA', 'A', 'kΩ', 'µF', 'MB']);
  assert.deepEqual([fittingUnit('mm²', 0.02).id, fittingUnit('€', 120000).id, fittingUnit('V', 0).id], ['mm²', '€', 'V']);
});

test('numbers are read and written the way pupils do', () => {
  assert.deepEqual(['4,7', '4.7', ' 1 500 ', '2*10^-3', '1/4', '-3', '', 'abc', '1/0'].map(readTyped), [4.7, 4.7, 1500, 0.002, 0.25, -3, null, null, null]);
  assert.deepEqual([1 / 3, 0.0025532, 230000, 123456, 12345.678, 1.5e-7, 4.2e12].map((x) => showNumber(x, 'de')), ['0,33333', '0,0025532', '230000', '123456', '12345,7', '1,5 · 10^-7', '4,2 · 10^12']);
  assert.equal(showNumber(1234.5, 'de', true), '1.234,50');
  assert.equal(showNumber(0.1 + 0.2, 'en'), '0.3');
});

test('search, tests and subjects lead to the right formulas', () => {
  const ids = (list: readonly { id: string }[]) => list.map((f) => f.id);
  assert.equal(ids(searchFormulas('ohm', 'de'))[0], 'ohm');
  assert.ok(ids(searchFormulas('spannungsfall drehstrom', 'de')).includes('drop-3'));
  assert.ok(ids(searchFormulas('flache kreis', 'de')).length === 0 && ids(searchFormulas('fläche kreis', 'de')).includes('circle'));
  assert.ok(ids(searchFormulas('voltage divider', 'en')).includes('divider'));
  assert.deepEqual(searchFormulas('  ', 'de'), []);
  assert.deepEqual(['Elektrotechnik', 'ET', 'Mathematik', 'Mathe LK', 'Physik', 'Wirtschaftslehre', 'IT-Systeme', 'Informationstechnik', 'Deutsch', 'Englisch', 'Kommunikation'].map(shelfOf), ['electric', 'electric', 'maths', 'maths', 'physics', 'business', 'it', 'it', null, null, null]);
  const circuits = ids(formulasFor('Elektrotechnik', ['Reihen- und Parallelschaltung']));
  assert.ok(circuits.includes('parallel') && circuits.includes('parallel-3'), circuits.join());
  const functions = ids(formulasFor('Mathematik', ['Quadratische Funktionen']));
  assert.ok(functions.includes('pq') && functions.includes('vertex-form'), functions.join());
  assert.equal(functions.some((id) => by(id).shelf !== 'maths'), false);
  assert.deepEqual(ids(formulasFor('Englisch', ['Vokabeltest Unit 4'])), []);
  assert.deepEqual(ids(formulasFor('Elektrotechnik', ['Klausur 2'])), []);
  assert.ok(ids(relatedTo(by('pq'))).includes('abc'));
});
