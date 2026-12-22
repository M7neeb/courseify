import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUSINESS_DRILLS } from './businessDrills.ts';
import katex from 'katex';
import { checkDrillAnswer, makeProblem, seededRng, type DrillProblem, type Level } from './drills.ts';

type Vars = Record<string, string>;
const n = (s: string | number) => parseFloat(String(s));

/** Every kind of problem worked out again from nothing but the values its prompt shows, without rounding on the way. */
const AGAIN: Record<string, (v: Vars) => number> = {
  'buy.target': (v) => n(v.list) - (n(v.list) * n(v.off)) / 100,
  'buy.cash': (v) => ((n(v.list) * (100 - n(v.off))) / 100) * (1 - n(v.early) / 100),
  'buy.landed': (v) => n(v.list) * (1 - n(v.off) / 100) * (1 - n(v.early) / 100) + n(v.freight),
  'vat.gross': (v) => n(v.net) * (1 + n(v.rate) / 100),
  'vat.net': (v) => n(v.gross) / (1 + n(v.rate) / 100),
  'vat.tax': (v) => n(v.gross) - n(v.gross) / (1 + n(v.rate) / 100),
  'sell.own': (v) => n(v.cost) * (1 + n(v.overhead) / 100),
  'sell.cash': (v) => n(v.cost) * (1 + n(v.overhead) / 100) * (1 + n(v.profit) / 100),
  'sell.target': (v) => (n(v.cost) * (1 + n(v.overhead) / 100) * (1 + n(v.profit) / 100)) / (1 - n(v.early) / 100),
  'even.pieces': (v) => Math.ceil(n(v.fixed) / (n(v.price) - n(v.variable)) - 1e-9),
  'even.profit': (v) => n(v.count) * (n(v.price) - n(v.variable)) - n(v.fixed),
  'interest.years': (v) => (n(v.sum) * n(v.rate) * n(v.years)) / 100,
  'interest.days': (v) => (n(v.sum) * n(v.rate) * n(v.days)) / 36000,
  'interest.early': (v) => (n(v.early) / (100 - n(v.early))) * (360 / (n(v.due) - n(v.within))) * 100,
  'worth.year': (v) => n(v.cost) / n(v.life),
  'worth.left': (v) => n(v.cost) - (n(v.cost) / n(v.life)) * n(v.after),
  'worth.first': (v) => (n(v.cost) / n(v.life) / 12) * (13 - n(v.month))
};

const each = (use: (p: DrillProblem, level: Level) => void) => {
  for (const def of BUSINESS_DRILLS)
    for (const level of [1, 2, 3] as Level[]) {
      const rng = seededRng(level * 91 + def.id.length);
      for (let i = 0; i < 400; i++) use(makeProblem(def.id, level, rng)!, level);
    }
};
const asked = (p: DrillProblem) => {
  const first = p.prompt[0]!;
  assert.ok('k' in first);
  return { key: first.k.replace('drill.b.', ''), v: (first.v ?? {}) as Vars };
};

test('every answer matches a second calculation from the shown values', () => {
  const seen = new Set<string>();
  each((p, level) => {
    const { key, v } = asked(p);
    assert.ok(AGAIN[key], key);
    seen.add(key);
    const want = AGAIN[key]!(v);
    assert.ok(Math.abs(Number(p.answer) - want) <= 0.0051, `${key} L${level} ${JSON.stringify(v)}: ${p.answer} instead of ${want}`);
    assert.ok(checkDrillAnswer(p, p.answer) && checkDrillAnswer(p, p.answer.replace('.', ',')), key);
    if (p.unit) assert.ok(checkDrillAnswer(p, `${p.answer} ${p.unit}`), key);
    assert.ok(Number(p.answer) > 0, key);
  });
  assert.deepEqual([...seen].sort(), Object.keys(AGAIN).sort());
});

test('a problem that does not come out even says how to round', () => {
  each((p) => {
    const { key, v } = asked(p);
    const want = AGAIN[key]!(v);
    const even = Math.abs(want * 100 - Math.round(want * 100)) < 1e-6;
    assert.equal(p.prompt.some((l) => 'k' in l && l.k === 'drill.e.round'), !even, `${key} ${want}`);
  });
});

test('the usual slips are not counted as right', () => {
  each((p) => {
    const { key, v } = asked(p);
    const slips: Record<string, number> = {
      'buy.cash': n(v.list) * (1 - (n(v.off) + n(v.early)) / 100),
      'vat.net': n(v.gross) * (1 - n(v.rate) / 100),
      'vat.tax': (n(v.gross) * n(v.rate)) / 100,
      'sell.cash': n(v.cost) * (1 + (n(v.overhead) + n(v.profit)) / 100),
      'sell.target': n(v.cost) * (1 + n(v.overhead) / 100) * (1 + n(v.profit) / 100) * (1 + n(v.early) / 100),
      'even.pieces': Math.floor(n(v.fixed) / n(v.price)),
      'interest.days': (n(v.sum) * n(v.rate) * n(v.days)) / 36500,
      'worth.first': (n(v.cost) / n(v.life) / 12) * (12 - n(v.month))
    };
    if (key in slips) assert.ok(!checkDrillAnswer(p, slips[key]!.toFixed(2)), `${key} ${JSON.stringify(v)} takes ${slips[key]}`);
  });
});

test('every formula can be drawn, and the solution ends with the answer', () => {
  each((p) => {
    const formulas = p.steps.flatMap((l) => ('tex' in l ? [l.tex] : []));
    for (const f of formulas) {
      assert.doesNotThrow(() => katex.renderToString(f, { strict: 'ignore' }), f);
    }
    const last = p.steps.at(-1)!;
    assert.ok(('tex' in last ? last.tex : 'k' in last ? String(last.v?.n) : '').includes(p.answer), `${JSON.stringify(last)} ${p.answer}`);
  });
});
