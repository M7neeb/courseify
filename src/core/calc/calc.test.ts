import { test } from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { evaluate, compile } from '../expr.ts';
import { frac, outOfRoot, readFrac, tex, text, toNumber } from './fraction.ts';
import { readLogic } from './it.ts';
import { pq } from './maths.ts';
import { startValues, toolById, TOOLS, TOOL_SHELVES } from './tools.ts';
import { isWay, type Way } from './way.ts';

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const solve = (id: string, values: Record<string, string | number>, lang: 'de' | 'en' = 'en') => toolById(id)!.solve({ ...startValues(toolById(id)!, lang), ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])) }, lang);
function way(id: string, values: Record<string, string | number>, lang: 'de' | 'en' = 'en'): Way {
  const a = solve(id, values, lang);
  assert.ok(isWay(a), `${id} ${JSON.stringify(values)}: ${JSON.stringify(a)}`);
  return a;
}
/** What a line of TeX is worth, for checking it against a plain calculation. */
function worth(s: string): number {
  let x = s.replace(/\\approx.*$/, '').replace(/\{,\}/g, '.');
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

test('every line of every tool draws, in both languages, with its own start values and with odd ones', () => {
  const odd: Record<string, Record<string, string>[]> = {
    pq: [{ a: '-1', b: '0', c: '-4' }, { a: '1/3', b: '0,5', c: '-7' }, { a: '0', b: '0', c: '0' }, { a: '2', b: '3', c: '0' }],
    vertex: [{ a: '-1', b: '3', c: '0' }, { a: '1/3', b: '0', c: '-1' }],
    line: [{ y2: '2' }, { y1: '0', y2: '0' }, { x1: '-3', y1: '-1/3' }],
    system3: [{ a1: '0', a2: '0', a3: '0' }, { a1: '0' }, { b1: '-1', c1: '0', c2: '-1/3' }],
    system2: [{ a1: '0' }, { a2: '4', b2: '6' }, { a2: '4', b2: '6', d2: '26' }],
    curve: [{ a: '0' }, { b: '1', c: '1', d: '1' }, { a: '1', b: '0', c: '0', d: '0' }, { a: '1', b: '1', c: '-5', d: '1' }, { a: '-1/3', c: '4', d: '0' }],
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
