import { test } from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { evaluate, compile } from '../expr.ts';
import { frac, outOfRoot, readFrac, tex, text, toNumber } from './fraction.ts';
import { nextE12 } from './electric.ts';
import { readLogic } from './it.ts';
import { pq } from './maths.ts';
import { searchTools, startValues, toolById, TOOLS, TOOL_SHELVES } from './tools.ts';
import { isWay, type Way } from './way.ts';

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const solve = (id: string, values: Record<string, string | number | undefined>, lang: 'de' | 'en' = 'en') => toolById(id)!.solve({ ...startValues(toolById(id)!, lang), ...Object.fromEntries(Object.entries(values).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]]))) }, lang);
function way(id: string, values: Record<string, string | number>, lang: 'de' | 'en' = 'en'): Way {
  const a = solve(id, values, lang);
  assert.ok(isWay(a), `${id} ${JSON.stringify(values)}: ${JSON.stringify(a)}`);
  return a;
}
/** What a line of TeX is worth, for checking it against a plain calculation. */
function worth(s: string): number {
  let x = s.replace(/\\approx.*$/, '').replace(/\{,\}/g, '.').replace(/\^\{(-?\d+)\}/g, '^($1)');
  for (let i = 0; i < 5; i++) x = x.replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))');
  return evaluate(x.replace(/\\cdot/g, '*').replace(/\\[;,]/g, ' '));
}
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), `${what}: ${a} is not ${b}`);

test('numbers are read exactly, and a quarter is a quarter', () => {
  for (const [s, v] of [['3', 3], ['-0,25', -0.25], ['1/3', 1 / 3], ['1.5/2', 0.75], ['−4', -4], [',5', 0.5]] as const) near(toNumber(readFrac(s)!), v, s);
  for (const s of ['', 'x', '1/0', '1/2/3', '-', '1,2,3', '.', '1e5']) assert.equal(readFrac(s), null, s);
  assert.equal(tex(readFrac('0,1')!, 'de'), '0{,}1');
  assert.equal(tex(frac(-1, 3), 'de'), '-\\frac{1}{3}');
  assert.equal(text(frac(5, 4), 'de'), '1,25');
  assert.equal(text(frac(5, 1000), 'en'), '0.005');
  assert.deepEqual(outOfRoot(72n), { s: 6n, r: 2n });
});

test('the pq formula: roots solve the equation, and none are found where there are none', () => {
  for (let k = 0; k < 1500; k++) {
    const [p, q] = [frac(int(-24, 24), int(1, 4)), frac(int(-60, 60), int(1, 4))];
    const { roots } = pq(p, q, 'en');
    const [P, Q] = [toNumber(p), toNumber(q)];
    const D = (P * P) / 4 - Q;
    assert.equal(roots.length, D > 1e-12 ? 2 : Math.abs(D) <= 1e-12 ? 1 : 0, `${P} ${Q}`);
    for (const r of roots) {
      assert.ok(Math.abs(r.v * r.v + P * r.v + Q) < 1e-6 * (1 + r.v * r.v), `${P} ${Q} ${r.v}`);
      near(worth(r.tex), r.v, r.tex);
    }
  }
});

test('quadratic equations with a number in front, without x, without the rest, or without x²', () => {
  for (let k = 0; k < 1500; k++) {
    const [a, b, c] = [int(-6, 6), int(-9, 9), int(-9, 9)];
    const got = way('pq', { a, b, c });
    const xs = got.result.map((r) => worth(r.split(' = ')[1]!));
    for (const x of xs) near(a * x * x + b * x + c, 0, `${a} ${b} ${c}: ${x}`);
    const D = b * b - 4 * a * c;
    assert.equal(xs.length, a !== 0 ? (D > 0 ? 2 : D === 0 ? 1 : 0) : b !== 0 ? 1 : 0);
    if (xs.length === 0) assert.equal(got.words![0], a === 0 && c === 0 ? 'Every number is a solution.' : 'No real solution');
  }
});

test('the vertex form is the same parabola', () => {
  for (let k = 0; k < 600; k++) {
    const [a, b, c] = [int(1, 6) * (rnd() < 0.5 ? -1 : 1), int(-9, 9), int(-9, 9)];
    const got = way('vertex', { a, b, c });
    const form = got.result[0]!.replace('f(x) = ', '');
    for (const x of [-2, 0, 1.5, 4]) near(worth(form.replace(/x/g, `(${x})`).replace(/(\d)\(/g, '$1*(')), a * x * x + b * x + c, `${a} ${b} ${c}: ${form}`);
  }
  assert.ok('why' in solve('vertex', { a: 0 }));
});

test('a line goes through both points', () => {
  for (let k = 0; k < 600; k++) {
    const [x1, y1, x2, y2] = [int(-9, 9), int(-9, 9), int(-9, 9), int(-9, 9)];
    if (x1 === x2) {
      assert.ok('why' in solve('line', { x1, y1, x2, y2 }));
      continue;
    }
    const f = compile(way('line', { x1, y1, x2, y2 }).graph!.functions[0]!.expr, ['x']);
    near(f({ x: x1 }), y1, 'first');
    near(f({ x: x2 }), y2, 'second');
  }
});

test('systems of two and three: put back in, the solution fits; otherwise it says why there is none', () => {
  let [none, many] = [0, 0];
  for (const n of [2, 3] as const) {
    for (let k = 0; k < 1200; k++) {
      const rows = Array.from({ length: n }, () => Array.from({ length: n + 1 }, () => (k % 2 ? int(-3, 3) : int(-1, 1))));
      const values: Record<string, number> = {};
      rows.forEach((r, i) => r.forEach((v, j) => (values[`${j === n ? 'd' : 'abc'[j]}${i + 1}`] = v)));
      const got = way(`system${n}`, values);
      const det = n === 2 ? rows[0]![0]! * rows[1]![1]! - rows[0]![1]! * rows[1]![0]! : [0, 1, 2].reduce((s, i) => s + rows[0]![i]! * (rows[1]![(i + 1) % 3]! * rows[2]![(i + 2) % 3]! - rows[1]![(i + 2) % 3]! * rows[2]![(i + 1) % 3]!), 0);
      if (det === 0) {
        assert.equal(got.result.length, 0);
        if (got.words![0] === 'No solution') none++;
        else many++;
        continue;
      }
      const xs = got.result[0]!.split(' \\qquad ').map((s) => worth(s.split(' = ')[1]!));
      assert.equal(xs.length, n);
      for (const r of rows) near(xs.reduce((s, x, i) => s + x * r[i]!, 0), r[n]!, JSON.stringify(rows));
    }
  }
  assert.ok(none > 20 && many > 20, `${none} ${many}`);
});

test('curve sketching: zeros are zeros, and the points are where the slope is flat', () => {
  for (let k = 0; k < 800; k++) {
    const c = [k % 4 === 0 ? 0 : int(1, 3) * (rnd() < 0.5 ? -1 : 1), int(1, 5) * (rnd() < 0.5 ? -1 : 1), int(-6, 6), int(-6, 6)];
    const got = way('curve', { a: c[0]!, b: c[1]!, c: c[2]!, d: c[3]! });
    const f = (x: number) => ((c[0]! * x + c[1]!) * x + c[2]!) * x + c[3]!;
    const df = (x: number) => (3 * c[0]! * x + 2 * c[1]!) * x + c[2]!;
    const ddf = (x: number) => 6 * c[0]! * x + 2 * c[1]!;
    // Every change of sign is a zero it has to have found.
    const zeros = got.graph!.points.filter((p) => p[1] === 0).map((p) => p[0]);
    let [changes, last] = [0, Math.sign(f(-200.0137))];
    for (let x = -200.0137; x < 200; x += 0.0211) {
      const s = Math.sign(f(x));
      if (s && last && s !== last) {
        changes++;
        assert.ok(zeros.some((z) => Math.abs(z - x) < 0.03), `${c}: zero near ${x}`);
      }
      if (s) last = s;
    }
    if (/No zero/.test(got.result[0]!)) assert.equal(changes, 0, String(c));
    for (const line of got.result.slice(1)) {
      const m = /^([HLI])\((.+) \\mid (.+)\)$/.exec(line)!;
      const [x, y] = [worth(m[2]!), worth(m[3]!)];
      assert.ok(Math.abs(f(x) - y) < 0.05, `${c} ${line}`);
      if (m[1] === 'I') near(ddf(x), 0, line);
      else assert.ok(Math.abs(df(x)) < 0.05 && Math.sign(ddf(x)) === (m[1] === 'H' ? -1 : 1), `${c} ${line}`);
    }
    const flat = c[0] === 0 ? 1 : 4 * c[1]! ** 2 - 12 * c[0]! * c[2]!;
    assert.equal(got.result.filter((l) => /^[HL]\(/.test(l)).length, c[0] === 0 ? 1 : flat > 0 ? 2 : 0, String(c));
  }
});

test('fractions, and the two that numbers have in common', () => {
  for (let k = 0; k < 1500; k++) {
    const [n1, d1, n2, d2] = [int(-12, 12), int(1, 15), int(-12, 12), int(1, 15)];
    const op = '+-*/'[k % 4]!;
    if (op === '/' && n2 === 0) {
      assert.ok('why' in solve('fractions', { n1, d1, n2, d2, op }));
      continue;
    }
    const [a, b] = [n1 / d1, n2 / d2];
    near(worth(way('fractions', { n1, d1, n2, d2, op }).result[0]!.split(' = ')[1]!), op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b, `${n1}/${d1} ${op} ${n2}/${d2}`);
  }
  for (let k = 0; k < 300; k++) {
    const [a, b] = [int(1, 400), int(1, 400)];
    let g = Math.min(a, b);
    while (a % g || b % g) g--;
    const [x, y] = way('gcd', { a, b }).result.map((r) => Number(r.split(' = ')[1]));
    assert.deepEqual([x, y], [g, (a * b) / g]);
  }
  assert.ok('why' in solve('gcd', { a: 0 }));
  assert.ok('why' in solve('fractions', { d1: 0 }));
});

test('number systems agree with each other', () => {
  const digits = (s: string) => s.replace(/^.*\\text\{([0-9A-F ]+)\}_.*$/, '$1').replace(/ /g, '');
  for (let k = 0; k < 600; k++) {
    const v = k < 5 ? k : int(0, 2 ** (1 + (k % 30)));
    for (const [from, radix] of [['dec', 10], ['bin', 2], ['hex', 16], ['oct', 8]] as const) {
      const got = way('bases', { n: v.toString(radix), from });
      for (const line of got.result) assert.equal(parseInt(digits(line), Number(/_\{(\d+)\}$/.exec(line)![1])), v, line);
      assert.equal(got.result.length, 3);
      const table = got.steps.find((s) => s.table)?.table;
      if (table) assert.equal(table.rows.map((r) => r[2]).reverse().join(''), v.toString(2));
    }
  }
  assert.ok('why' in solve('bases', { n: '12', from: 'bin' }));
  assert.ok('why' in solve('bases', { n: 'G', from: 'hex' }));
});

test('negative numbers as bits, there and back', () => {
  for (const w of [8, 16, 32]) {
    for (let k = 0; k < 300; k++) {
      const v = k === 0 ? -(2 ** (w - 1)) : k === 1 ? 2 ** (w - 1) - 1 : k === 2 ? -1 : int(-(2 ** (w - 1)), 2 ** (w - 1) - 1);
      const bits = way('twos', { way: 'to', n: v, w }).result[0]!.replace(/[^01]/g, '');
      assert.equal(bits, BigInt.asUintN(w, BigInt(v)).toString(2).padStart(w, '0'));
      assert.equal(Number(way('twos', { way: 'from', n: bits, w }).result[0]), v);
    }
    assert.ok('why' in solve('twos', { way: 'to', n: 2 ** (w - 1), w }));
  }
});

test('binary sums with their carries', () => {
  for (let k = 0; k < 600; k++) {
    const [a, b] = [int(0, 4095), int(0, 4095)];
    const got = way('binary', { a: a.toString(2), b: b.toString(2) });
    assert.equal(parseInt(got.result[0]!.replace(/_2$/, '').replace(/[^01]/g, ''), 2), a + b);
    // Column by column the written carry fits.
    const [x, y, c, , s] = got.steps[0]!.mono!.map((l) => l.slice(2).replace(/ {3}\D+$/, ''));
    const w = s!.length;
    for (let i = w - 1; i >= 0; i--) {
      const sum = Number(x!.padStart(w)[i]!.trim() || 0) + Number(y!.padStart(w)[i]!.trim() || 0) + Number(c!.padEnd(w)[i]!.trim() || 0);
      assert.equal(sum % 2, Number(s![i]!.trim() || 0), got.steps[0]!.mono!.join('\n'));
    }
  }
});

const num = (ip: string) => ip.split('.').reduce((n, x) => n * 256 + Number(x), 0);

test('a subnet holds its address, and a split network has room for everybody without overlaps', () => {
  for (let k = 0; k < 800; k++) {
    const ip = [int(1, 223), int(0, 255), int(0, 255), int(0, 255)].join('.');
    const prefix = int(1, 30);
    const words = way('subnet', { ip, prefix: `/${prefix}` }).words!.map((w) => w.split(': ')[1]!);
    const [net, mask, first, last, bc, hosts] = words;
    const base = num(net!.split(' ')[0]!);
    assert.equal(base % 2 ** (32 - prefix), 0);
    assert.ok(base <= num(ip) && num(ip) <= num(bc!));
    assert.equal(num(bc!) - base + 1, 2 ** (32 - prefix));
    assert.deepEqual([num(first!), num(last!)], [base + 1, num(bc!) - 1]);
    assert.equal(Number(hosts), 2 ** (32 - prefix) - 2);
    // The mask in place of the prefix says the same.
    assert.deepEqual(way('subnet', { ip, prefix: mask! }).words, way('subnet', { ip, prefix: `/${prefix}` }).words);
  }
  for (const prefix of ['/31', '/32']) assert.equal(way('subnet', { prefix }).words!.length, 2);
  for (const bad of ['192.168.1', '300.1.1.1', '1.2.3.4.5', '']) assert.ok('why' in solve('subnet', { ip: bad }));
  for (const bad of ['/33', '255.0.255.0', '', '/0']) assert.ok('why' in solve('subnet', { prefix: bad }));
  assert.deepEqual(way('subnet', { ip: '10.0.0.1/8', prefix: '' }).words, way('subnet', { ip: '10.0.0.1', prefix: '/8' }).words);

  let full = 0;
  for (let k = 0; k < 500; k++) {
    const needs = Array.from({ length: int(1, 6) }, () => int(1, 90));
    const got = solve('split', { ip: '172.16.5.9', prefix: '/23', needs: needs.join(', ') });
    if (!isWay(got)) {
      assert.ok(needs.reduce((s, n) => s + 2 ** Math.max(2, Math.ceil(Math.log2(n + 2))), 0) > 512);
      full++;
      continue;
    }
    let next = num('172.16.4.0');
    const sorted = [...needs].sort((a, b) => b - a);
    got.words!.forEach((line, i) => {
      const [, n, net, p] = /^(\d+) devices?: ([\d.]+) \/(\d+)$/.exec(line)!;
      const size = 2 ** (32 - Number(p));
      assert.equal(Number(n), sorted[i]);
      assert.equal(num(net!), next);
      assert.equal(num(net!) % size, 0);
      assert.ok(size - 2 >= sorted[i]! && (size === 4 || size / 2 - 2 < sorted[i]!), line);
      next += size;
    });
    assert.ok(next <= num('172.16.6.0'));
  }
  assert.ok(full > 5);
});

test('truth tables agree with the computer, whatever way the signs are written', () => {
  const js = (s: string, on: Record<string, number>) => {
    // The same order as in the tool: not, and, xor, or.
    const f = new Function(...Object.keys(on), `return (${s}) ? 1 : 0`);
    return f(...Object.values(on)) as number;
  };
  for (const [ours, theirs] of [
    ['A UND (B ODER NICHT C)', 'A && (B || !C)'],
    ['a and b or c', '(A && B) || C'],
    ['¬A ∧ ¬B', '!A && !B'],
    ['A xor B xor C', '(A !== B) !== C'],
    ['!(A & B) | C ^ A', '!(A && B) || (C !== A)'],
    ['A + B * C', 'A || (B && C)'],
    ['A || !A && D', 'A || (!A && D)']
  ] as const) {
    const got = way('logic', { f: ours });
    const table = got.steps[0]!.table!;
    const vars = table.head.filter((h) => h.length === 1);
    assert.equal(table.rows.length, 2 ** vars.length);
    for (const r of table.rows) assert.equal(Number(r.at(-1)), js(theirs, Object.fromEntries(vars.map((v, i) => [v, Number(r[i])]).map(([v, x]) => [v, !!x])) as never), `${ours} ${r}`);
    // The normal form, read again, is the same function.
    const dnf = got.steps[1]?.mono?.[0];
    if (dnf) assert.deepEqual(way('logic', { f: dnf }).steps[0]!.table!.rows.map((r) => r.at(-1)), table.rows.map((r) => r.at(-1)), dnf);
  }
  for (const bad of ['A B', 'A UND', '(A', 'A)', 'AB ODER C', '§', 'A UND UND B']) assert.equal(readLogic(bad), null, bad);
  assert.ok('why' in solve('logic', { f: 'A&B&C&D&E&F' }));
  assert.match(way('logic', { f: 'A or not A' }).steps[1]!.say, /Always 1/);
});

test('resistor networks', () => {
  const total = (net: string, u = '') => way('network', { net, u }).result[0]!;
  assert.equal(total('100 + 220'), 'R_{\\text{ges}} = 320\\,\\Omega');
  assert.equal(total('100 || 100'), 'R_{\\text{ges}} = 50\\,\\Omega');
  assert.equal(total('300 | 300 | 300'), 'R_{\\text{ges}} = 100\\,\\Omega');
  assert.equal(total('4,7k'), 'R_{\\text{ges}} = 4700\\,\\Omega');
  assert.equal(total('4k7 + 300'), 'R_{\\text{ges}} = 5000\\,\\Omega');
  // Side by side binds tighter than in a row.
  assert.equal(total('100 + 220 || 330'), total('100 + (220 || 330)'));
  assert.equal(total('100 + (220 || 330)'), 'R_{\\text{ges}} = 232\\,\\Omega');
  assert.equal(total('(100 + 50) || (100 + 200)'), 'R_{\\text{ges}} = 100\\,\\Omega');
  const got = way('network', { net: '100 + 140', u: '12' });
  assert.deepEqual(got.result.slice(1), ['I = 50\\,\\text{mA}', 'P = 0.6\\,\\text{W}']);
  for (const bad of ['', '100 +', '100 220', '(100', 'abc', '0', '100 || ']) assert.ok('why' in solve('network', { net: bad }), bad);
  assert.ok('why' in solve('network', { u: '-3' }));
  assert.equal(way('rings', {}).result[0], 'R = 4700\\,\\Omega \\pm 5\\,\\%');
  assert.equal(way('rings', { r1: 'brown', r2: 'black', r3: 'black', m: 'gold', t: 'brown' }).result[0], 'R = 10\\,\\Omega \\pm 1\\,\\%');
});

test('integrals and areas agree with adding up thin strips', () => {
  for (let k = 0; k < 400; k++) {
    const c = [int(-2, 2), int(-3, 3), int(-4, 4), int(-4, 4)];
    const u = int(-4, 2);
    const o = u + int(1, 4);
    const f = (x: number) => ((c[0]! * x + c[1]!) * x + c[2]!) * x + c[3]!;
    const got = way('integral', { a: c[0]!, b: c[1]!, c: c[2]!, d: c[3]!, u, o });
    let [sum, area] = [0, 0];
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const y = f(u + ((i + 0.5) * (o - u)) / N);
      sum += (y * (o - u)) / N;
      area += (Math.abs(y) * (o - u)) / N;
    }
    const last = (line: string) => worth(line.split(/ = |\\approx /)[1]!);
    assert.ok(Math.abs(last(got.result[0]!) - sum) < 2e-3, `${c} ${u} ${o}: ${got.result[0]} ${sum}`);
    assert.ok(Math.abs(worth(got.result[1]!.replace(/^A (= )?/, '').replace(/^\\approx /, '')) - area) < 3e-3, `${c} ${u} ${o}: ${got.result[1]} ${area}`);
  }
  assert.ok('why' in solve('integral', { u: 3, o: 1 }));
});

test('a tangent touches: same value and same slope there', () => {
  for (let k = 0; k < 300; k++) {
    const c = [int(-2, 2), int(-3, 3), int(-4, 4), int(-4, 4)];
    const x = int(-3, 3);
    const got = way('tangent', { a: c[0]!, b: c[1]!, c: c[2]!, d: c[3]!, x });
    const [f, t, n] = got.graph!.functions.map((g) => compile(g.expr, ['x']));
    near(f!({ x }), t!({ x }), 'value');
    near((f!({ x: x + 1e-5 }) - f!({ x: x - 1e-5 })) / 2e-5, t!({ x: x + 1 }) - t!({ x }), 'slope');
    if (n) near((t!({ x: x + 1 }) - t!({ x })) * (n({ x: x + 1 }) - n({ x })), -1, 'right angle');
  }
});

test('mean, median and spread, with the separators people use', () => {
  const words = (list: string, lang: 'de' | 'en' = 'en') => Object.fromEntries(way('stats', { list }, lang).words!.map((w) => w.split(': ')));
  assert.deepEqual(words('4; 8; 6; 5; 7'), { Mean: '6', Median: '6', Range: '4 to 8 (4)', 'Standard deviation': '1.414', Count: '5' });
  assert.equal(words('2,5; 3,5', 'de').Mittelwert, '3');
  assert.equal(words('2, 4, 6').Mean, '4');
  assert.equal(words('2 4 4 10').Median, '4');
  for (let k = 0; k < 300; k++) {
    const list = Array.from({ length: int(1, 15) }, () => int(-20, 20));
    const m = list.reduce((s, x) => s + x, 0) / list.length;
    const sd = Math.sqrt(list.reduce((s, x) => s + (x - m) ** 2, 0) / list.length);
    const got = words(list.join('; '));
    assert.ok(Math.abs(Number(got.Mean) - m) < 1e-3 && Math.abs(Number(got['Standard deviation']) - sd) < 1e-3, `${list} ${JSON.stringify(got)}`);
  }
  for (const bad of ['', 'a; b', '1;;x']) assert.ok('why' in solve('stats', { list: bad }), bad);
});

test('the binomial distribution adds up to one', () => {
  const p = (line: string) => worth(/\\approx (.*?) =/.exec(line)![1]!);
  for (let k = 0; k < 200; k++) {
    const n = int(1, 40);
    const hits = int(0, n);
    const chance = int(0, 20) / 20;
    const got = way('binomial', { n, k: hits, p: chance }).result.map(p);
    let c = 1;
    for (let i = 1; i <= hits; i++) c = (c * (n - i + 1)) / i;
    assert.ok(Math.abs(got[0]! - c * chance ** hits * (1 - chance) ** (n - hits)) < 1e-4);
    assert.ok(Math.abs(got[1]! + got[2]! - got[0]! - 1) < 3e-4, `${n} ${hits} ${chance}: ${got}`);
  }
  assert.equal(way('binomial', { p: '50%', n: 2, k: 1 }).result[0], 'P(X = 1) \\approx 0.5 = 50\\,\\%');
  for (const bad of [{ p: '2' }, { p: 'x' }, { k: 11 }, { n: 0 }, { n: 2.5 }]) assert.ok('why' in solve('binomial', bad), JSON.stringify(bad));
});

test('vectors: the cross product is at a right angle to both', () => {
  for (let k = 0; k < 300; k++) {
    const [a, b] = [0, 1].map(() => [int(-5, 5), int(-5, 5), int(-5, 5)]);
    if (a!.every((x) => x === 0) || b!.every((x) => x === 0)) continue;
    const got = way('vectors', { a1: a![0]!, a2: a![1]!, a3: a![2]!, b1: b![0]!, b2: b![1]!, b3: b![2]! });
    const c = /pmatrix\} (.*) \\end/.exec(got.result[2]!)![1]!.split(' \\\\ ').map(Number);
    const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);
    assert.equal(dot(c, a!), 0);
    assert.equal(dot(c, b!), 0);
    near(Number(got.result[0]!.split(' = ')[1]), dot(a!, b!), 'dot');
    const angle = Number(/(-?[\d.]+)\^/.exec(got.result[1]!)![1]);
    assert.ok(Math.abs(Math.cos((angle * Math.PI) / 180) - dot(a!, b!) / Math.sqrt(dot(a!, a!) * dot(b!, b!))) < 3e-4);
  }
  assert.ok('why' in solve('vectors', { a1: 0, a2: 0, a3: 0 }));
});

test('triangles come out the same from whatever three values are given', () => {
  const values = (lines: string[]) => lines.slice(0, 2).flatMap((l) => [...l.matchAll(/(?:approx|=) ([\d.]+)/g)].map((m) => Number(m[1])));
  const empty = { a: '', b: '', c: '', aw: '', bw: '', cw: '' };
  let double = 0;
  for (let k = 0; k < 300; k++) {
    const [A, B] = [int(20, 100), int(20, 60)];
    const C = 180 - A - B;
    if (C < 15) continue;
    const s = int(2, 9) / Math.sin((A * Math.PI) / 180);
    const real = [A, B, C].map((w) => s * Math.sin((w * Math.PI) / 180));
    const f = (v: number) => v.toFixed(7);
    const all = { a: f(real[0]!), b: f(real[1]!), c: f(real[2]!), aw: A, bw: B, cw: C };
    for (const keys of [['a', 'b', 'c'], ['a', 'b', 'cw'], ['b', 'c', 'aw'], ['a', 'c', 'bw'], ['a', 'aw', 'bw'], ['c', 'aw', 'bw'], ['b', 'bw', 'cw'], ['a', 'b', 'aw'], ['b', 'c', 'bw']] as const) {
      const got = way('triangle', { ...empty, ...Object.fromEntries(keys.map((x) => [x, all[x]])) });
      const want = [...real, A, B, C];
      const fits = (list: number[]) => list.every((v, i) => Math.abs(v - want[i]!) < 0.02);
      if (fits(values(got.result))) continue;
      // Then it has to be the second triangle that belongs to the same three values.
      assert.ok(got.words, `${keys} ${A} ${B} ${C}: ${got.result}`);
      const angles = [...got.steps.find((x) => /second/.test(x.say))!.tex![0]!.matchAll(/approx ([\d.]+)/g)].map((m) => Number(m[1]));
      assert.ok([A, B, C].every((w, i) => Math.abs(w - angles[i]!) < 0.02), `${keys} ${A} ${B} ${C}: ${angles}`);
      double++;
    }
  }
  assert.ok(double > 10);
  for (const bad of [{ a: 1, b: 2, c: 5 }, { a: 3 }, { aw: 60, bw: 60, cw: 60 }, { a: 1, b: 9, aw: 80 }, { a: 1, aw: 100, bw: 90 }, { a: 1, b: 2, c: 2, aw: 20 }, { a: -1, b: 2, c: 2 }]) assert.ok('why' in solve('triangle', { ...empty, ...bad }), JSON.stringify(bad));
});

test('growth goes through both points, and the doubling time doubles', () => {
  for (let k = 0; k < 300; k++) {
    const [x1, y1, x2, y2] = [int(-3, 3), int(1, 50), int(4, 9), int(1, 90)];
    if (y1 === y2) continue;
    const got = way('growth', { x1, y1, x2, y2 });
    const f = compile(got.graph!.functions[0]!.expr, ['x']);
    near(f({ x: x1 }), y1, 'first');
    near(f({ x: x2 }), y2, 'second');
    const t = Number(/approx (-?[\d.]+)/.exec(got.steps.at(-1)!.tex![0]!)![1]);
    assert.ok(Math.abs(f({ x: t }) / f({ x: 0 }) - (y2 > y1 ? 2 : 0.5)) < 0.01);
  }
  for (const bad of [{ y1: 0 }, { x2: 0 }, { y2: 200 }, { y2: -4 }]) assert.ok('why' in solve('growth', bad), JSON.stringify(bad));
});

test('files, disks and rights', () => {
  const words = (id: string, v: Record<string, string | number>) => Object.fromEntries(way(id, v).words!.map((w) => w.split(/: (.+)/).slice(0, 2)));
  assert.deepEqual(words('image', {}), { Size: '5.93 MiB', 'In bytes': '6220800', Sending: '1 s' });
  assert.equal(words('image', { n: '', s: '' }).Size, '5.93 MiB');
  assert.equal(words('image', { n: 1000 }).Size, '5.79 GiB');
  for (const [level, n, tb, fail] of [['0', 4, '16', '0'], ['1', 2, '4', '1'], ['5', 4, '12', '1'], ['6', 6, '16', '2'], ['10', 4, '8', '1 for sure, up to 2 if they are in different pairs']] as const) {
    const got = words('raid', { level, n });
    assert.deepEqual([got.Usable, got['May fail']], [`${tb} TB`, fail], level);
  }
  for (const bad of [{ level: '5', n: 2 }, { level: '6', n: 3 }, { level: '10', n: 5 }, { n: 0 }, { s: 0 }]) assert.ok('why' in solve('raid', bad), JSON.stringify(bad));
  for (let d = 0; d < 512; d++) {
    const o = d.toString(8).padStart(3, '0');
    const letters = words('chmod', { r: o })['As letters']!;
    assert.equal(words('chmod', { r: letters })['As a number'], o);
    assert.equal(words('chmod', { r: `-${letters}` })['As a number'], o);
  }
  assert.equal(words('chmod', { r: '754' })['As letters'], 'rwxr-xr--');
  for (const bad of ['', '888', 'rwx', '75', 'xwrxwrxwr']) assert.ok('why' in solve('chmod', { r: bad }), bad);
  assert.deepEqual([words('ipv6', {}).Short, words('ipv6', { ip: '::1' }).Kind, words('ipv6', { ip: 'fe80::1/64' })['Written out']], ['2001:db8::a00:0:0:1', 'Loopback, the device itself', 'fe80:0000:0000:0000:0000:0000:0000:0001']);
  for (const bad of ['', '1::2::3', '12345::', 'x']) assert.ok('why' in solve('ipv6', { ip: bad }), bad);
});

test('floating point: the bits are those the computer uses, and the written binary is the number', () => {
  const view = new DataView(new ArrayBuffer(4));
  for (let k = 0; k < 500; k++) {
    const v = k % 3 ? int(-4000, 4000) / 2 ** int(0, 9) : int(-9999, 9999) / 1000;
    if (v === 0) continue;
    const got = way('float', { n: v });
    view.setFloat32(0, v);
    assert.equal(got.words![0]!.replace(/\D/g, ''), view.getUint32(0).toString(2).padStart(32, '0'), String(v));
    const [whole, part = ''] = got.steps[1]!.mono![0]!.split(' = ')[1]!.replace(' ...', '').split('.');
    const back = parseInt(whole!, 2) + (part ? parseInt(part, 2) / 2 ** part.length : 0);
    assert.ok(Math.abs(back - Math.abs(Math.fround(v))) < 1e-9, `${v}: ${back}`);
    assert.equal(/\.\.\./.test(got.steps[1]!.mono![0]!), Math.fround(v) !== v, String(v));
  }
  assert.match(way('float', { n: '-6,625' }).words![1]!, /C0D40000/);
  assert.equal(way('float', { n: 0 }).words![1], 'Hex: 00000000');
});

test('cables, LEDs and what power costs', () => {
  const got = way('cable', { l: 25, i: 16, u: 230, p: 3 });
  // 2 * 25 * 16 / (56 * 6.9) = 2.07, so 2.5 mm².
  assert.match(got.steps[1]!.tex![0]!, /approx 2\.07/);
  assert.equal(got.result[0], 'A = 2.5\\,\\text{mm}^2');
  assert.match(way('cable', { l: 25, i: 16, u: 400, p: 3, net: '3' }).result[0]!, /= 1\.5/);
  assert.match(way('cable', { l: 900, i: 200 }).words![0]!, /240/);
  for (const bad of [{ l: 0 }, { p: 100 }, { i: '' }]) assert.ok('why' in solve('cable', bad), JSON.stringify(bad));
  assert.deepEqual(way('led', {}).result, ['R = 500\\,\\Omega \\;\\Rightarrow\\; 560\\,\\Omega', 'P \\approx 0.179\\,\\text{W}']);
  assert.ok('why' in solve('led', { u: 5, d: 2, n: 3 }));
  assert.deepEqual([nextE12(470), nextE12(471), nextE12(9000), nextE12(1), nextE12(0.83)], [470, 560, 10000, 1, 1]);
  assert.deepEqual(way('cost', {}, 'de').result, ['W = 211{,}2\\,\\text{kWh}', 'K = 73{,}92\\,\\text{€}']);
  for (const bad of [{ h: 25 }, { d: 400 }, { p: 'x' }]) assert.ok('why' in solve('cost', bad), JSON.stringify(bad));
});

test('tools are found by what the task is called', () => {
  const ids = (q: string, lang: 'de' | 'en' = 'de') => searchTools(q, lang).map((t) => t.id);
  assert.equal(ids('subnetz')[0], 'subnet');
  assert.ok(ids('Gauß').includes('system3') && ids('gauss').includes('system2'));
  assert.deepEqual(ids('kurvendiskussion'), ['curve']);
  assert.ok(ids('half life', 'en').includes('growth'));
  assert.deepEqual([ids(''), ids('zzz')], [[], []]);
});

test('every line of every tool draws, in both languages, with its own start values and with odd ones', () => {
  const odd: Record<string, Record<string, string>[]> = {
    pq: [{ a: '-1', b: '0', c: '-4' }, { a: '1/3', b: '0,5', c: '-7' }, { a: '0', b: '0', c: '0' }, { a: '2', b: '3', c: '0' }],
    vertex: [{ a: '-1', b: '3', c: '0' }, { a: '1/3', b: '0', c: '-1' }],
    line: [{ y2: '2' }, { y1: '0', y2: '0' }, { x1: '-3', y1: '-1/3' }],
    system3: [{ a1: '0', a2: '0', a3: '0' }, { a1: '0' }, { b1: '-1', c1: '0', c2: '-1/3' }],
    system2: [{ a1: '0' }, { a2: '4', b2: '6' }, { a2: '4', b2: '6', d2: '26' }],
    curve: [{ a: '0' }, { b: '1', c: '1', d: '1' }, { a: '1', b: '0', c: '0', d: '0' }, { a: '1', b: '1', c: '-5', d: '1' }, { a: '-1/3', c: '4', d: '0' }],
    integral: [{ a: '1', b: '0', c: '-4', d: '0', u: '-2', o: '2' }, { a: '1', b: '1', c: '-5', d: '1', u: '-1', o: '3' }, { b: '-1', c: '0', u: '1/3', o: '1,5' }],
    tangent: [{ x: '1' }, { a: '-1/3', x: '-0,5' }],
    stats: [{ list: '1; 1; 2' }, { list: '-3; 2,5' }, { list: '7' }],
    binomial: [{ p: '0' }, { p: '1' }, { k: '0' }, { n: '1000', k: '500', p: '50 %' }],
    vectors: [{ b1: '4', b2: '2', b3: '4' }, { b1: '-1/3', b2: '0', b3: '1/3' }],
    triangle: [{ a: '3', b: '4', c: '5', cw: '' }, { a: '5', b: '7', cw: '', aw: '40' }, { b: '', aw: '50' }],
    growth: [{ y2: '50' }, { x1: '-1', y1: '1/3' }],
    float: [{ n: '0,1' }, { n: '100000000' }, { n: '-0,75' }],
    cable: [{ net: '3', m: '35' }, { l: '2000' }],
    fractions: [{ op: '-' }, { op: '*', n1: '-3' }, { op: '/', n2: '-5' }]
  };
  let lines = 0;
  for (const tool of TOOLS) {
    assert.ok(TOOL_SHELVES.includes(tool.shelf));
    assert.deepEqual([...new Set(tool.rows.flat().flatMap((r) => (typeof r === 'string' ? r.split('/') : [])))].sort(), tool.fields.map((f) => f.id).sort(), tool.id);
    for (const lang of ['de', 'en'] as const) {
      for (const values of [{}, ...(odd[tool.id] ?? [])]) {
        const got = way(tool.id, values, lang);
        assert.ok(got.steps.length > 0 && got.result.length + (got.words?.length ?? 0) > 0, tool.id);
        for (const line of [...got.result, ...got.steps.flatMap((s) => s.tex ?? []), ...tool.rows.flat().flatMap((r) => (typeof r === 'string' ? [] : [r.tex]))]) {
          assert.doesNotMatch(katex.renderToString(line, { displayMode: true, throwOnError: false, strict: false }), /katex-error/, `${tool.id}: ${line}`);
          assert.doesNotMatch(line, /undefined|NaN|\[object|\+ -|- -/, `${tool.id}: ${line}`);
          if (lang === 'de') assert.doesNotMatch(line, /\d\.\d/, `${tool.id}: ${line}`);
          lines++;
        }
        for (const s of got.steps) for (const r of s.table?.rows ?? []) assert.equal(r.length, s.table!.head.length, tool.id);
      }
    }
  }
  assert.ok(lines > 400);
});
