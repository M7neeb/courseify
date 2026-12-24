// Physics drills: motion, forces, energy, density, pressure and heat. Falling and lifting count with
// g = 9.81 m/s², water with c = 4.19 kJ/(kg·K) and 1000 kg/m³. drills.ts puts these in its list.

import type { DrillDef, Line } from './drills.ts';
import { int, lines, num, pick, solve, u } from './electricDrills.ts';

const k = (key: string, v?: Record<string, string | number>): Line => (v ? { k: `drill.p.${key}`, v } : { k: `drill.p.${key}` });
/** A value with its unit, for a sentence. */
const w = (x: number, unit: string): string => `${num(x)}\u00a0${unit}`;

const G = 9.81;
const C = 4.19;
const M = '\\text{m}';
const S = '\\text{s}';
const KG = '\\text{kg}';
const N = '\\text{N}';
const J = '\\text{J}';
const KJ = '\\text{kJ}';
const MS = '\\tfrac{\\text{m}}{\\text{s}}';
const KMH = '\\tfrac{\\text{km}}{\\text{h}}';
const MS2 = '\\tfrac{\\text{m}}{\\text{s}^2}';

/** Speeds in km/h that come out even in m/s. */
const EVEN = [18, 36, 54, 72, 90, 108, 126, 144];
const toMs = (kmh: number, name = 'v'): Line[] => [k('s.kmh'), ...lines(`${name} = \\frac{${num(kmh)}}{3.6}\\,${MS} = ${u(kmh / 3.6, MS)}`)];

const kmh: DrillDef = {
  id: 'kmh',
  group: 'physics',
  make(rng, level) {
    if (level === 2) {
      const v = int(rng, 4, 60);
      return solve([k('kmh.up', { v: w(v, 'm/s') })], v * 3.6, 'km/h', [k('s.up')], `v = ${v} \\cdot 3.6`, KMH);
    }
    const v = level === 1 ? pick(rng, EVEN) : int(rng, 20, 280);
    return solve([k('kmh.down', { v: w(v, 'km/h') })], v / 3.6, 'm/s', [k('s.down')], `v = \\frac{${v}}{3.6}`, MS);
  }
};

const motion: DrillDef = {
  id: 'motion',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const v = int(rng, 2, 40);
      const t = int(rng, 5, 60);
      return solve([k('motion.v', { s: w(v * t, 'm'), t: w(t, 's') })], v, 'm/s', [k('s.speed')], `v = \\frac{s}{t} = \\frac{${v * t}}{${t}}`, MS);
    }
    if (level === 2) {
      const v = pick(rng, EVEN);
      const s = 50 * int(rng, 2, 40);
      return solve([k('motion.t', { v: w(v, 'km/h'), s: w(s, 'm') })], s / (v / 3.6), 's', [...toMs(v), k('s.time')], `t = \\frac{s}{v} = \\frac{${s}}{${num(v / 3.6)}}`, S);
    }
    const [v1, v2] = [pick(rng, [10, 12, 15, 20, 24]), pick(rng, [30, 40, 50, 60])];
    const [t1, t2] = [pick(rng, [0.5, 1, 1.5, 2]), pick(rng, [0.5, 1, 1.5, 2])];
    const [s1, s2] = [v1 * t1, v2 * t2];
    return solve([k('motion.mean', { s1: w(s1, 'km'), v1: w(v1, 'km/h'), s2: w(s2, 'km'), v2: w(v2, 'km/h') })], (s1 + s2) / (t1 + t2), 'km/h', [
      k('s.parts'),
      ...lines(`t_1 = \\frac{${num(s1)}}{${v1}} = ${u(t1, '\\text{h}')}`),
      ...lines(`t_2 = \\frac{${num(s2)}}{${v2}} = ${u(t2, '\\text{h}')}`),
      k('s.mean')
    ], `v = \\frac{s_1 + s_2}{t_1 + t_2} = \\frac{${num(s1 + s2)}}{${num(t1 + t2)}}`, KMH);
  }
};

const acceleration: DrillDef = {
  id: 'acceleration',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const t = int(rng, 2, 12);
      const a = pick(rng, [1, 1.5, 2, 2.5, 3, 4]);
      if (rng() < 0.5) return solve([k('acc.a', { v: w(a * t, 'm/s'), t: w(t, 's') })], a, 'm/s²', [k('s.acc')], `a = \\frac{\\Delta v}{t} = \\frac{${num(a * t)}}{${t}}`, MS2);
      return solve([k('acc.v', { a: w(a, 'm/s²'), t: w(t, 's') })], a * t, 'm/s', [k('s.gain')], `v = a \\cdot t = ${a} \\cdot ${t}`, MS);
    }
    if (level === 2) {
      if (rng() < 0.5) {
        const v = pick(rng, EVEN.slice(2));
        const t = int(rng, 4, 14);
        return solve([k('acc.car', { v: w(v, 'km/h'), t: w(t, 's') })], v / 3.6 / t, 'm/s²', [...toMs(v), k('s.acc')], `a = \\frac{\\Delta v}{t} = \\frac{${num(v / 3.6)}}{${t}}`, MS2);
      }
      const a = pick(rng, [1.2, 1.5, 2, 2.4, 3, 3.5]);
      const t = int(rng, 3, 10);
      return solve([k('acc.s', { a: w(a, 'm/s²'), t: w(t, 's') })], 0.5 * a * t * t, 'm', [k('s.way')], `s = \\frac{1}{2} \\cdot a \\cdot t^2 = 0.5 \\cdot ${a} \\cdot ${t}^2`, M);
    }
    const v = pick(rng, EVEN.slice(1));
    const a = pick(rng, [4, 5, 6, 7, 8]);
    const ms = v / 3.6;
    return solve([k('acc.brake', { v: w(v, 'km/h'), a: w(a, 'm/s²') })], (ms * ms) / (2 * a), 'm', [...toMs(v), k('s.brake')], `s = \\frac{v^2}{2 \\cdot a} = \\frac{${num(ms)}^2}{2 \\cdot ${a}}`, M);
  }
};

const fall: DrillDef = {
  id: 'free-fall',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const t = pick(rng, [0.5, 1, 1.5, 2, 2.5, 3, 4]);
      return solve([k('fall.v', { t: w(t, 's') }), k('e.g')], G * t, 'm/s', [k('s.fallV')], `v = g \\cdot t = ${G} \\cdot ${t}`, MS);
    }
    if (level === 2) {
      const t = pick(rng, [0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4]);
      return solve([k('fall.h', { t: w(t, 's') }), k('e.g')], 0.5 * G * t * t, 'm', [k('s.fallH')], `h = \\frac{1}{2} \\cdot g \\cdot t^2 = 0.5 \\cdot ${G} \\cdot ${t}^2`, M);
    }
    const h = int(rng, 2, 90);
    if (rng() < 0.5) return solve([k('fall.t', { h: w(h, 'm') }), k('e.g')], Math.sqrt((2 * h) / G), 's', [k('s.fallT')], `t = \\sqrt{\\frac{2 \\cdot h}{g}} = \\sqrt{\\frac{2 \\cdot ${h}}{${G}}}`, S);
    return solve([k('fall.hit', { h: w(h, 'm') }), k('e.g')], Math.sqrt(2 * G * h), 'm/s', [k('s.fallHit')], `v = \\sqrt{2 \\cdot g \\cdot h} = \\sqrt{2 \\cdot ${G} \\cdot ${h}}`, MS);
  }
};

const force: DrillDef = {
  id: 'force',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const m = int(rng, 2, 90);
      if (rng() < 0.5) return solve([k('force.weight', { m: w(m, 'kg') }), k('e.g')], m * G, 'N', [k('s.weight')], `F_G = m \\cdot g = ${m} \\cdot ${G}`, N);
      const a = pick(rng, [0.5, 1.5, 2, 2.5, 3, 4]);
      return solve([k('force.f', { m: w(m, 'kg'), a: w(a, 'm/s²') })], m * a, 'N', [k('s.newton')], `F = m \\cdot a = ${m} \\cdot ${a}`, N);
    }
    if (level === 2) {
      const m = 50 * int(rng, 16, 40);
      const F = 100 * int(rng, 12, 70);
      return solve([k('force.a', { m: w(m, 'kg'), F: w(F, 'N') })], F / m, 'm/s²', [k('s.newtonA')], `a = \\frac{F}{m} = \\frac{${F}}{${m}}`, MS2);
    }
    const m = 5 * int(rng, 2, 16);
    const mu = pick(rng, [0.1, 0.2, 0.3, 0.4]);
    const rub = mu * m * G;
    // Always enough to get it moving.
    const F = 10 * Math.ceil((rub + m * pick(rng, [0.8, 1.5, 2.5])) / 10);
    return solve([k('force.rub', { m: w(m, 'kg'), F: w(F, 'N'), mu: num(mu) }), k('e.g')], (F - rub) / m, 'm/s²', [
      k('s.rub'),
      { tex: `F_R = \\mu \\cdot m \\cdot g` },
      ...lines(`F_R = ${mu} \\cdot ${m} \\cdot ${G} = ${num(Number(rub.toFixed(4)))}\\,${N}`),
      k('s.rest')
    ], `a = \\frac{F - F_R}{m} = \\frac{${F} - ${num(Number(rub.toFixed(4)))}}{${m}}`, MS2);
  }
};

const lever: DrillDef = {
  id: 'lever',
  group: 'physics',
  make(rng, level) {
    if (level === 3) {
      const [m1, m2, m3] = [int(rng, 20, 45), int(rng, 20, 45), int(rng, 60, 95)];
      const [l1, l2] = [pick(rng, [1.5, 1.8, 2, 2.2]), pick(rng, [0.8, 1, 1.2])];
      const left = m1 * l1 + m2 * l2;
      return solve([k('lever.seesaw', { m1: w(m1, 'kg'), l1: w(l1, 'm'), m2: w(m2, 'kg'), l2: w(l2, 'm'), m3: w(m3, 'kg') })], left / m3, 'm', [
        k('s.seesaw'),
        { tex: `m_1 \\cdot l_1 + m_2 \\cdot l_2 = m_3 \\cdot l_3` },
        { tex: `${m1} \\cdot ${l1} + ${m2} \\cdot ${l2} = ${num(left)}` }
      ], `l_3 = \\frac{${num(left)}}{${m3}}`, M);
    }
    const F1 = 10 * int(rng, 5, 60);
    const l1 = pick(rng, [0.1, 0.2, 0.25, 0.3, 0.4, 0.5]);
    const l2 = pick(rng, [0.8, 1, 1.2, 1.5, 1.6, 2]);
    const first = [k('s.lever'), { tex: 'F_1 \\cdot l_1 = F_2 \\cdot l_2' }];
    if (level === 1) return solve([k('lever.f', { F1: w(F1, 'N'), l1: w(l1, 'm'), l2: w(l2, 'm') })], (F1 * l1) / l2, 'N', first, `F_2 = \\frac{F_1 \\cdot l_1}{l_2} = \\frac{${F1} \\cdot ${l1}}{${l2}}`, N);
    const F2 = 10 * int(rng, 3, 20);
    return solve([k('lever.l', { F1: w(F1, 'N'), l1: w(l1, 'm'), F2: w(F2, 'N') })], (F1 * l1) / F2, 'm', first, `l_2 = \\frac{F_1 \\cdot l_1}{F_2} = \\frac{${F1} \\cdot ${l1}}{${F2}}`, M);
  }
};

const work: DrillDef = {
  id: 'work-power',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const s = int(rng, 2, 40);
      const F = 5 * int(rng, 4, 80);
      return solve([k('work.w', { F: w(F, 'N'), s: w(s, 'm') })], F * s, 'J', [k('s.work')], `W = F \\cdot s = ${F} \\cdot ${s}`, J);
    }
    const m = 10 * int(rng, 5, 120);
    const h = int(rng, 2, 25);
    const t = int(rng, 4, 40);
    const W = m * G * h;
    const lift = [k('s.lift'), { tex: 'W = m \\cdot g \\cdot h' }, ...lines(`W = ${m} \\cdot ${G} \\cdot ${h} = ${num(Number(W.toFixed(4)))}\\,${J}`)];
    if (level === 2) return solve([k('work.p', { m: w(m, 'kg'), h: w(h, 'm'), t: w(t, 's') }), k('e.g')], W / t, 'W', [...lift, k('s.power')], `P = \\frac{W}{t} = \\frac{${num(Number(W.toFixed(4)))}}{${t}}`, '\\text{W}');
    const eta = pick(rng, [60, 70, 75, 80, 85, 90]);
    const P = W / t;
    return solve([k('work.motor', { m: w(m, 'kg'), h: w(h, 'm'), t: w(t, 's'), eta: `${eta}\u00a0%` }), k('e.g')], P / (eta / 100) / 1000, 'kW', [
      ...lift,
      k('s.power'),
      ...lines(`P_{ab} = \\frac{W}{t} = ${num(Number((P / 1000).toFixed(4)))}\\,\\text{kW}`),
      k('s.eta')
    ], `P_{zu} = \\frac{P_{ab}}{\\eta} = \\frac{${num(Number((P / 1000).toFixed(4)))}}{${num(eta / 100)}}`, '\\text{kW}');
  }
};

const energy: DrillDef = {
  id: 'mech-energy',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const m = int(rng, 1, 80);
      if (rng() < 0.5) {
        const h = int(rng, 1, 30);
        return solve([k('energy.pot', { m: w(m, 'kg'), h: w(h, 'm') }), k('e.g')], m * G * h, 'J', [k('s.pot')], `E = m \\cdot g \\cdot h = ${m} \\cdot ${G} \\cdot ${h}`, J);
      }
      const v = int(rng, 2, 15);
      return solve([k('energy.kin', { m: w(m, 'kg'), v: w(v, 'm/s') })], 0.5 * m * v * v, 'J', [k('s.kin')], `E = \\frac{1}{2} \\cdot m \\cdot v^2 = 0.5 \\cdot ${m} \\cdot ${v}^2`, J);
    }
    if (level === 2) {
      const m = 50 * int(rng, 16, 40);
      const v = pick(rng, EVEN);
      const ms = v / 3.6;
      return solve([k('energy.car', { m: w(m, 'kg'), v: w(v, 'km/h') })], (0.5 * m * ms * ms) / 1000, 'kJ', [...toMs(v), k('s.kin'), ...lines(`E = 0.5 \\cdot ${m} \\cdot ${num(ms)}^2 = ${num(0.5 * m * ms * ms)}\\,${J}`), k('s.kilo')], `E = \\frac{${num(0.5 * m * ms * ms)}}{1000}`, KJ);
    }
    const v0 = int(rng, 2, 12);
    const h = int(rng, 3, 40);
    return solve([k('energy.coaster', { v0: w(v0, 'm/s'), h: w(h, 'm') }), k('e.g')], Math.sqrt(v0 * v0 + 2 * G * h), 'm/s', [
      k('s.keep'),
      { tex: '\\tfrac{1}{2} v^2 = \\tfrac{1}{2} v_0^2 + g \\cdot h' },
      k('s.mass')
    ], `v = \\sqrt{v_0^2 + 2 \\cdot g \\cdot h} = \\sqrt{${v0}^2 + 2 \\cdot ${G} \\cdot ${h}}`, MS);
  }
};

const GCM = '\\tfrac{\\text{g}}{\\text{cm}^3}';
const CM3 = '\\text{cm}^3';
const STUFF = [['alu', 2.7], ['steel', 7.85], ['copper', 8.96], ['lead', 11.34], ['oak', 0.7], ['glass', 2.5]] as const;

const density: DrillDef = {
  id: 'density',
  group: 'physics',
  make(rng, level) {
    const [stuff, rho] = pick(rng, STUFF);
    if (level === 1) {
      const V = 10 * int(rng, 2, 50);
      return solve([k(`density.rho.${stuff}`, { m: w(Number((rho * V).toFixed(2)), 'g'), V: w(V, 'cm³') })], rho, 'g/cm³', [k('s.density')], `\\rho = \\frac{m}{V} = \\frac{${num(Number((rho * V).toFixed(2)))}}{${V}}`, GCM);
    }
    const [a, b, c] = [int(rng, 2, 20), int(rng, 2, 20), int(rng, 2, 20)];
    const V = a * b * c;
    const volume = [k('s.volume'), ...lines(`V = ${a} \\cdot ${b} \\cdot ${c} = ${V}\\,${CM3}`)];
    const size = { a, b, c: w(c, 'cm') };
    if (level === 2) return solve([k(`density.m.${stuff}`, { ...size, rho: w(rho, 'g/cm³') })], rho * V, 'g', [...volume, k('s.mass2')], `m = \\rho \\cdot V = ${rho} \\cdot ${V}`, '\\text{g}');
    const kg = Number(((rho * V) / 1000).toFixed(2)) || 0.01;
    return solve([k('density.block', { ...size, m: w(kg, 'kg') })], (kg * 1000) / V, 'g/cm³', [...volume, k('s.gram'), ...lines(`m = ${u(kg, KG)} = ${num(kg * 1000)}\\,\\text{g}`)], `\\rho = \\frac{m}{V} = \\frac{${num(kg * 1000)}}{${V}}`, GCM);
  }
};

const pressure: DrillDef = {
  id: 'pressure',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const A = pick(rng, [0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 2, 4]);
      const F = 10 * int(rng, 5, 90);
      return solve([k('pressure.p', { F: w(F, 'N'), A: w(A, 'm²') })], F / A, 'Pa', [k('s.pressure')], `p = \\frac{F}{A} = \\frac{${F}}{${A}}`, '\\text{Pa}');
    }
    if (level === 2) {
      const h = int(rng, 1, 60);
      return solve([k('pressure.water', { h: w(h, 'm') }), k('e.water')], (1000 * G * h) / 100000, 'bar', [k('s.depth'), { tex: 'p = \\rho \\cdot g \\cdot h' }, ...lines(`p = 1000 \\cdot ${G} \\cdot ${h} = ${num(1000 * G * h)}\\,\\text{Pa}`), k('s.bar')], `p = \\frac{${num(1000 * G * h)}}{100000}`, '\\text{bar}');
    }
    const F1 = 10 * int(rng, 5, 40);
    const A1 = int(rng, 2, 12);
    const A2 = 10 * int(rng, 5, 60);
    return solve([k('pressure.press', { F1: w(F1, 'N'), A1: w(A1, 'cm²'), A2: w(A2, 'cm²') })], (F1 * A2) / A1, 'N', [k('s.press'), { tex: '\\frac{F_1}{A_1} = \\frac{F_2}{A_2}' }], `F_2 = \\frac{F_1 \\cdot A_2}{A_1} = \\frac{${F1} \\cdot ${A2}}{${A1}}`, N);
  }
};

const heat: DrillDef = {
  id: 'heat',
  group: 'physics',
  make(rng, level) {
    if (level === 1) {
      const m = pick(rng, [0.5, 1, 1.5, 2, 5, 10, 80]);
      const from = int(rng, 8, 25);
      const to = pick(rng, [40, 60, 80, 100]);
      return solve([k('heat.q', { m: w(m, 'kg'), from: w(from, '°C'), to: w(to, '°C') }), k('e.c')], m * C * (to - from), 'kJ', [k('s.heat'), ...lines(`\\Delta T = ${to} - ${from} = ${to - from}\\,\\text{K}`)], `Q = m \\cdot c \\cdot \\Delta T = ${m} \\cdot ${C} \\cdot ${to - from}`, KJ);
    }
    if (level === 2) {
      const m = pick(rng, [1, 2, 4, 5, 10, 20]);
      const Q = 10 * int(rng, 5 * m, 30 * m);
      return solve([k('heat.t', { m: w(m, 'kg'), Q: w(Q, 'kJ') }), k('e.c')], Q / (m * C), 'K', [k('s.heatT')], `\\Delta T = \\frac{Q}{m \\cdot c} = \\frac{${Q}}{${m} \\cdot ${C}}`, '\\text{K}');
    }
    const m = pick(rng, [0.5, 0.8, 1, 1.2, 1.5, 1.7]);
    const from = int(rng, 10, 22);
    const P = pick(rng, [1, 1.5, 1.8, 2, 2.2, 2.4]);
    const eta = pick(rng, [80, 85, 90]);
    const Q = m * C * (100 - from);
    const q = num(Number(Q.toFixed(4)));
    return solve([k('heat.kettle', { P: w(P, 'kW'), eta: `${eta}\u00a0%`, m: w(m, 'kg'), from: w(from, '°C') }), k('e.c')], Q / ((P * eta) / 100), 's', [
      k('s.heat'),
      ...lines(`Q = ${m} \\cdot ${C} \\cdot ${100 - from} = ${q}\\,${KJ}`),
      k('s.useful'),
      ...lines(`P_{ab} = ${P} \\cdot ${num(eta / 100)} = ${num((P * eta) / 100)}\\,\\text{kW}`),
      k('s.boil')
    ], `t = \\frac{Q}{P_{ab}} = \\frac{${q}}{${num((P * eta) / 100)}}`, S);
  }
};

export const PHYSICS_DRILLS: DrillDef[] = [kmh, motion, acceleration, fall, force, lever, work, energy, density, pressure, heat];
