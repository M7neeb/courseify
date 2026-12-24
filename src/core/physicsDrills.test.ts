import { test } from 'node:test';
import assert from 'node:assert/strict';
import katex from 'katex';
import { checkDrillAnswer, makeProblem, seededRng, type DrillProblem, type Level } from './drills.ts';
import { PHYSICS_DRILLS } from './physicsDrills.ts';
import { drillsFor } from './practiceTest.ts';

type Vars = Record<string, string>;
const n = (s: string | number) => parseFloat(String(s));
const G = 9.81;
const ms = (v: string) => (n(v) * 1000) / 3600;

/** Every kind of problem worked out again, in base units, from nothing but the values its prompt shows. */
const AGAIN: Record<string, (v: Vars) => number> = {
  'kmh.down': (v) => ms(v.v!),
  'kmh.up': (v) => (n(v.v!) * 3600) / 1000,
  'motion.v': (v) => n(v.s!) / n(v.t!),
  'motion.t': (v) => n(v.s!) / ms(v.v!),
  'motion.mean': (v) => (n(v.s1!) + n(v.s2!)) / (n(v.s1!) / n(v.v1!) + n(v.s2!) / n(v.v2!)),
  'acc.a': (v) => n(v.v!) / n(v.t!),
  'acc.v': (v) => n(v.a!) * n(v.t!),
  'acc.car': (v) => ms(v.v!) / n(v.t!),
  // Mean speed times time.
  'acc.s': (v) => ((n(v.a!) * n(v.t!)) / 2) * n(v.t!),
  'acc.brake': (v) => (ms(v.v!) / 2) * (ms(v.v!) / n(v.a!)),
  'fall.v': (v) => G * n(v.t!),
  'fall.h': (v) => ((G * n(v.t!)) / 2) * n(v.t!),
  'fall.t': (v) => Math.sqrt(n(v.h!) / (G / 2)),
  'fall.hit': (v) => G * Math.sqrt((2 * n(v.h!)) / G),
  'force.weight': (v) => n(v.m!) * G,
  'force.f': (v) => n(v.m!) * n(v.a!),
  'force.a': (v) => n(v.F!) / n(v.m!),
  'force.rub': (v) => n(v.F!) / n(v.m!) - n(v.mu!) * G,
  'lever.f': (v) => n(v.F1!) * (n(v.l1!) / n(v.l2!)),
  'lever.l': (v) => n(v.l1!) * (n(v.F1!) / n(v.F2!)),
  'lever.seesaw': (v) => (n(v.m1!) * G * n(v.l1!) + n(v.m2!) * G * n(v.l2!)) / (n(v.m3!) * G),
  'work.w': (v) => n(v.F!) * n(v.s!),
  'work.p': (v) => n(v.m!) * G * (n(v.h!) / n(v.t!)),
  'work.motor': (v) => (n(v.m!) * G * (n(v.h!) / n(v.t!))) / (n(v.eta!) * 10),
  'energy.pot': (v) => n(v.m!) * G * n(v.h!),
  'energy.kin': (v) => (n(v.m!) / 2) * n(v.v!) ** 2,
  'energy.car': (v) => (n(v.m!) / 2000) * ms(v.v!) ** 2,
  'energy.coaster': (v) => Math.hypot(n(v.v0!), Math.sqrt(2 * G * n(v.h!))),
  'density.rho': (v) => n(v.m!) / n(v.V!),
  'density.m': (v) => n(v.a!) * n(v.b!) * n(v.c!) * n(v.rho!),
  'density.block': (v) => (n(v.m!) * 1000) / (n(v.a!) * n(v.b!) * n(v.c!)),
  'pressure.p': (v) => n(v.F!) / n(v.A!),
  'pressure.water': (v) => (n(v.h!) * G) / 100,
  'pressure.press': (v) => n(v.F1!) * (n(v.A2!) / n(v.A1!)),
  'heat.q': (v) => n(v.m!) * 4.19 * (n(v.to!) - n(v.from!)),
  'heat.t': (v) => n(v.Q!) / 4.19 / n(v.m!),
  'heat.kettle': (v) => (n(v.m!) * 4.19 * (100 - n(v.from!))) / (n(v.P!) * (n(v.eta!) / 100))
};

const each = (use: (p: DrillProblem, level: Level) => void) => {
  for (const def of PHYSICS_DRILLS)
    for (const level of [1, 2, 3] as Level[]) {
      const rng = seededRng(level * 57 + def.id.length);
      for (let i = 0; i < 300; i++) use(makeProblem(def.id, level, rng)!, level);
    }
};
const asked = (p: DrillProblem) => {
  const first = p.prompt[0]!;
  assert.ok('k' in first);
  return { key: first.k.replace('drill.p.', '').replace(/^(density\.(?:rho|m))\..*/, '$1'), v: (first.v ?? {}) as Vars };
};

test('every answer matches a second calculation from the shown values', () => {
  const seen = new Set<string>();
  each((p, level) => {
    const { key, v } = asked(p);
    assert.ok(AGAIN[key], key);
    seen.add(key);
    const want = AGAIN[key]!(v);
    assert.ok(Math.abs(Number(p.answer) - want) <= 0.0051, `${key} L${level} ${JSON.stringify(v)}: ${p.answer} instead of ${want}`);
    assert.ok(checkDrillAnswer(p, p.answer) && checkDrillAnswer(p, p.answer.replace('.', ',')) && checkDrillAnswer(p, `${p.answer} ${p.unit}`), `${key} ${p.answer} ${p.unit}`);
    assert.ok(Number(p.answer) > 0, `${key} ${JSON.stringify(v)}`);
  });
  assert.deepEqual([...seen].sort(), Object.keys(AGAIN).sort());
});

test('the usual slips are not counted as right', () => {
  const slips: Record<string, (v: Vars) => number> = {
    'kmh.down': (v) => n(v.v!) * 3.6,
    'motion.t': (v) => n(v.s!) / n(v.v!),
    'acc.car': (v) => n(v.v!) / n(v.t!),
    'acc.s': (v) => n(v.a!) * n(v.t!) ** 2,
    'acc.brake': (v) => n(v.v!) ** 2 / (2 * n(v.a!)),
    'fall.h': (v) => G * n(v.t!) ** 2,
    'force.rub': (v) => n(v.F!) / n(v.m!),
    'energy.kin': (v) => n(v.m!) * n(v.v!) ** 2,
    'work.motor': (v) => (n(v.m!) * G * n(v.h!)) / n(v.t!) / 1000,
    'heat.kettle': (v) => (n(v.m!) * 4.19 * (100 - n(v.from!))) / n(v.P!)
  };
  each((p) => {
    const { key, v } = asked(p);
    if (key in slips) assert.ok(!checkDrillAnswer(p, slips[key]!(v).toFixed(2)), `${key} ${JSON.stringify(v)}`);
  });
  // The mean of two speeds is only right when both parts take the same time.
  each((p) => {
    const { key, v } = asked(p);
    if (key !== 'motion.mean') return;
    const same = Math.abs(n(v.s1!) / n(v.v1!) - n(v.s2!) / n(v.v2!)) < 1e-9;
    assert.equal(checkDrillAnswer(p, String((n(v.v1!) + n(v.v2!)) / 2)), same);
  });
});

test('every formula can be drawn, fits a phone, and the solution ends with the answer', () => {
  each((p) => {
    for (const l of p.steps) {
      if (!('tex' in l)) continue;
      assert.doesNotThrow(() => katex.renderToString(l.tex, { strict: 'ignore' }), l.tex);
      assert.doesNotMatch(l.tex, /\d{3,}\.\d{5,}|NaN|undefined/, l.tex);
    }
    const last = p.steps.at(-1)!;
    assert.ok('tex' in last && last.tex.includes(p.answer), `${JSON.stringify(last)} ${p.answer}`);
  });
});

test('a topic that only sounds like physics brings no drill', () => {
  for (const topic of ['Coulomb force', 'Coulombkraft', 'Coulomb-Kraft', 'Elektrische Kräfte', 'Kaufkraft', 'Arbeitskräfte', 'Übertragungsgeschwindigkeit', 'Internet speed', 'Newton-Verfahren', 'Buchdruck', 'Drucker', 'Dichter der Romantik', 'Reibungsloser Ablauf', 'Kraftwerke']) assert.deepEqual(drillsFor(topic), [], topic);
});

test('a topic from school finds its drill', () => {
  for (const [topic, ids] of [['Gleichförmige Bewegung', ['kmh', 'motion']], ['Beschleunigte Bewegung', ['acceleration']], ['Freier Fall', ['free-fall']], ['Kräfte', ['force']], ['Hebelgesetz', ['lever']], ['Energieerhaltung', ['mech-energy']], ['Dichte', ['density']], ['Druck in Flüssigkeiten', ['pressure']], ['Kraft und Reibung', ['force']], ['Newtonsche Gesetze', ['force']], ['Newton\'s laws', ['force']], ['Bremsweg', ['acceleration']], ['Kinetische Energie', ['mech-energy']], ['Wärmemenge', ['heat']]] as const) assert.deepEqual(drillsFor(topic), ids, topic);
});
