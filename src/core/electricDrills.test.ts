import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDrillAnswer, localDecimals, makeProblem, seededRng, type DrillProblem, type Level } from './drills.ts';
import { BREAKERS, ELECTRIC_DRILLS, SIZES } from './electricDrills.ts';

type Vars = Record<string, string>;
const n = (s: string) => parseFloat(s);
const ohms = (list: string) => list.split(',').map(n);

/** Every kind of problem worked out again from nothing but the values its prompt shows. */
const AGAIN: Record<string, (v: Vars) => number> = {
  'series.R': (v) => ohms(v.list).reduce((a, b) => a + b),
  'series.I': (v) => n(v.u) / ohms(v.list).reduce((a, b) => a + b),
  'series.U1': (v) => (n(v.u) / (n(v.r1) + n(v.r2))) * n(v.r1),
  'parallel.two': (v) => 1 / (1 / n(v.r1) + 1 / n(v.r2)),
  'parallel.three': (v) => 1 / (1 / n(v.r1) + 1 / n(v.r2) + 1 / n(v.r3)),
  'parallel.mixed': (v) => n(v.r1) + 1 / (1 / n(v.r2) + 1 / n(v.r3)),
  'power.P': (v) => n(v.u) * n(v.i),
  'power.I': (v) => n(v.p) / n(v.u),
  'power.UR': (v) => n(v.u) * (n(v.u) / n(v.r)),
  'power.IR': (v) => n(v.i) * n(v.r) * n(v.i),
  'power.R': (v) => n(v.u) / (n(v.p) / n(v.u)),
  'power.Umax': (v) => Math.sqrt(n(v.p) / n(v.r)) * n(v.r),
  'power.lower': (v) => (n(v.p) * n(v.u2) ** 2) / n(v.u) ** 2,
  'energy.W': (v) => (n(v.p) * n(v.t)) / 1000,
  'energy.cost': (v) => ((n(v.p) * n(v.t) * n(v.days)) / 1000) * (n(v.price) / 100),
  'energy.P': (v) => (n(v.w) * 1000 * 60) / n(v.min),
  'eta.eta': (v) => (100 * n(v.out)) / n(v.in),
  'eta.in': (v) => (100 * n(v.out)) / n(v.eta),
  'eta.loss': (v) => n(v.in) * (1 - n(v.eta) / 100),
  'eta.chain': (v) => (n(v.a) * n(v.b)) / 100,
  'wire.R': (v) => (0.0178 * n(v.l)) / n(v.a),
  'wire.there': (v) => (0.0178 * n(v.l) * 2) / n(v.a),
  'wire.size': (v) => SIZES.filter((s) => (0.0178 * n(v.l)) / s <= n(v.r))[0],
  'drop.volts': (v) => (2 * n(v.l) * n(v.i)) / 56 / n(v.a),
  'drop.percent': (v) => ((2 * n(v.l) * n(v.i)) / 56 / n(v.a) / 230) * 100,
  'drop.three': (v) => (3 ** 0.5 * n(v.l) * n(v.i) * n(v.cos)) / 56 / n(v.a),
  'load.I1': (v) => n(v.p) / 230 / n(v.cos),
  'load.I3': (v) => n(v.p) / 400 / 3 ** 0.5 / n(v.cos),
  'load.breaker': (v) => BREAKERS.filter((b) => b * 400 * 3 ** 0.5 * n(v.cos) >= n(v.p))[0],
  'sine.T': (v) => 1000 / n(v.f),
  'sine.f': (v) => 1000 / n(v.t),
  'sine.peak': (v) => n(v.u) * 2 ** 0.5,
  'sine.eff': (v) => n(v.u) / 2 ** 0.5,
  'sine.moment': (v) => n(v.u) * Math.sin((n(v.t) / 20) * 2 * Math.PI),
  'prefix.p': (v) => {
    const size = (unit: string) => (unit.length === 1 ? 1 : { n: 1e-9, µ: 1e-6, m: 1e-3, k: 1e3, M: 1e6 }[unit[0]]!);
    return (n(v.value) * size(v.value.split(' ')[1])) / size(v.to);
  }
};

const each = (use: (p: DrillProblem, level: Level) => void) => {
  for (const def of ELECTRIC_DRILLS) {
    for (const level of [1, 2, 3] as Level[]) {
      const rng = seededRng(level * 77 + def.id.length);
      for (let i = 0; i < 400; i++) use(makeProblem(def.id, level, rng)!, level);
    }
  }
};

test('every answer matches the problem worked out a second way, and every kind comes up', () => {
  const seen = new Set<string>();
  each((p) => {
    const line = p.prompt[0] as { k: string; v: Vars };
    const kind = line.k.replace('drill.e.', '');
    seen.add(kind);
    const again = AGAIN[kind](line.v);
    assert.ok(Math.abs(again - Number(p.answer)) <= Math.max(0.00501, 1e-9 * again), `${kind} ${JSON.stringify(line.v)}: ${p.answer}, not ${again}`);
    assert.ok(Number(p.answer) > 0, `${kind}: ${p.answer}`);
  });
  assert.deepEqual([...seen].sort(), Object.keys(AGAIN).sort());
});

test('a problem says to round exactly when it does not come out even', () => {
  each((p) => {
    const says = p.prompt.some((l) => 'k' in l && l.k === 'drill.e.round');
    assert.equal(says, p.tolerance !== undefined, p.drill);
  });
});

test('rounding in between is fine, a wrong formula is not', () => {
  // 60 m of 2.5 mm² with 16 A: 0.43 Ω instead of 0.4272 Ω gives 6.88 V instead of 6.84 V. That is
  // more than the half percent allowed; 0.427 Ω gives 6.83 V and counts.
  const p: DrillProblem = { drill: 'x', prompt: [], steps: [], type: 'number', answer: '6.84', unit: 'V', tolerance: 6.84 * 0.005 };
  assert.ok(checkDrillAnswer(p, '6,83 V'));
  assert.ok(!checkDrillAnswer(p, '3,42'));
});

test('answers can be typed with their unit', () => {
  const p = (answer: string, unit: string): DrillProblem => ({ drill: 'x', prompt: [], steps: [], type: 'number', answer, unit });
  for (const [answer, unit] of [['2.5', 'mm²'], ['4.7', 'kΩ'], ['0.56', 'kWh'], ['12.6', '€'], ['20', 'ms'], ['50', 'Hz'], ['300', 'µA'], ['85', '%']]) {
    assert.ok(checkDrillAnswer(p(answer, unit), `${answer} ${unit}`), unit);
    assert.ok(checkDrillAnswer(p(answer, unit), `${answer.replace('.', ',')}${unit}`), unit);
  }
});

test('German shows decimal commas and leaves addresses alone', () => {
  assert.equal(localDecimals('2.5 mm²', 'de'), '2,5 mm²');
  assert.equal(localDecimals('1.5 · 2.5 · 4', 'de'), '1,5 · 2,5 · 4');
  assert.equal(localDecimals('U = 2.5\\,\\text{V}', 'de', true), 'U = 2{,}5\\,\\text{V}');
  assert.equal(localDecimals('192.168.1.0', 'de'), '192.168.1.0');
  assert.equal(localDecimals('2.5 mm²', 'en'), '2.5 mm²');
});
