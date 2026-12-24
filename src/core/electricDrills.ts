// Electrical engineering drills: unit prefixes, circuits, power and energy, wires and cables,
// alternating voltage. Copper counts with ρ = 0.0178 Ω·mm²/m and κ = 56 m/(Ω·mm²), the values
// German textbooks use. drills.ts puts these in its list.

import type { DrillDef, DrillProblem, Level, Line, Rng } from './drills.ts';

type Made = Omit<DrillProblem, 'drill'>;

export const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
export const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];
const k = (key: string, v?: Record<string, string | number>): Line => (v ? { k: key, v } : { k: key });
const tex = (s: string): Line => ({ tex: s });
/** Without float noise: 0.1 + 0.2 shows as 0.3. */
export const num = (x: number): string => String(Number(x.toPrecision(12)));
const round2 = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;
const exact = (x: number): boolean => Math.abs(x - round2(x)) < 1e-9;
/** The number with its unit, set in upright letters. */
export const u = (x: number, unit: string): string => `${num(round2(x))}\\,${unit}`;

const V = '\\text{V}';
const A = '\\text{A}';
const W = '\\text{W}';
const KW = '\\text{kW}';
const OHM = '\\Omega';
const MM2 = '\\text{mm}^2';
const M = '\\text{m}';

/** "I = U/R = 12/60 ≈ 0.2" as one line each: the formula, the numbers, the result. A single line is wider than a phone. */
export function lines(formula: string): Line[] {
  const [left, ...rest] = formula.split(/ (?==|\\approx)/);
  return rest.map((part) => tex(`${left} ${part}`));
}

/**
 * A problem with one number as its answer. When it doesn't come out even, the prompt says to round
 * to two decimals and answers worked out from rounded steps in between still count.
 */
export function solve(prompt: Line[], value: number, unit: string, steps: Line[], last: string, lastUnit: string): Made {
  const even = exact(value);
  return {
    prompt: even ? prompt : [...prompt, k('drill.e.round')],
    answer: num(round2(value)),
    type: 'number',
    unit,
    ...(even ? {} : { tolerance: Math.max(0.006, Math.abs(value) * 0.005) }),
    steps: [...steps, ...lines(`${last} ${even ? '=' : '\\approx'} ${u(value, lastUnit)}`)]
  };
}

// ---------- Unit prefixes ----------

const PREFIXES = [
  { p: 'n', t: '\\text{n}', e: -9 },
  { p: 'µ', t: '\\mu', e: -6 },
  { p: 'm', t: '\\text{m}', e: -3 },
  { p: '', t: '', e: 0 },
  { p: 'k', t: '\\text{k}', e: 3 },
  { p: 'M', t: '\\text{M}', e: 6 }
];
const QUANTITIES: { unit: string; t: string; from: number; to: number }[] = [
  { unit: 'A', t: '\\text{A}', from: 1, to: 3 },
  { unit: 'V', t: '\\text{V}', from: 2, to: 4 },
  { unit: 'Ω', t: '\\Omega', from: 3, to: 5 },
  { unit: 'W', t: '\\text{W}', from: 2, to: 5 },
  { unit: 'F', t: '\\text{F}', from: 0, to: 2 }
];

const prefixes: DrillDef = {
  id: 'prefixes',
  group: 'electric',
  make(rng, level) {
    const q = pick(rng, level === 1 ? QUANTITIES.slice(0, 4) : QUANTITIES);
    const jump = level === 3 ? 2 : 1;
    // The easy level stays with milli and kilo.
    const lo = level === 1 ? Math.max(q.from, 2) : q.from;
    const hi = level === 1 ? Math.min(q.to, 4) : q.to;
    const a = int(rng, lo, hi - jump);
    const down = rng() < 0.5;
    const [from, to] = down ? [PREFIXES[a + jump], PREFIXES[a]] : [PREFIXES[a], PREFIXES[a + jump]];
    const digits = int(rng, 1, 99);
    const value = down ? digits / pick(rng, [1, 10, 100]) : digits * pick(rng, [1, 10, 100]);
    const places = Math.abs(from.e - to.e);
    const answer = Number((value * 10 ** (from.e - to.e)).toPrecision(12));
    const text = answer < 0.001 ? answer.toFixed(9).replace(/0+$/, '') : num(answer);
    return {
      prompt: [k('drill.e.prefix.p', { value: `${num(value)} ${from.p}${q.unit}`, to: `${to.p}${q.unit}` })],
      answer: text,
      type: 'number',
      unit: `${to.p}${q.unit}`,
      steps: [
        k('drill.e.prefix.table'),
        k(down ? 'drill.e.prefix.down' : 'drill.e.prefix.up', { factor: num(10 ** places), n: places }),
        tex(`${num(value)}\\,${from.t}${q.t} = ${text}\\,${to.t}${q.t}`)
      ]
    };
  }
};

// ---------- Circuits ----------

const RESISTORS = [10, 12, 15, 20, 22, 25, 30, 33, 40, 47, 50, 60, 68, 75, 80, 100, 120, 150];

const series: DrillDef = {
  id: 'series',
  group: 'electric',
  make(rng, level) {
    const rs = Array.from({ length: level === 1 ? int(rng, 2, 3) : 2 }, () => pick(rng, RESISTORS));
    const total = rs.reduce((a, b) => a + b, 0);
    const list = rs.map((r) => `${r} Ω`).join(', ');
    const sum = lines(`R = ${rs.join(`\\,${OHM} + `)}\\,${OHM} = ${total}\\,${OHM}`);
    if (level === 1) return { prompt: [k('drill.e.series.R', { list })], answer: String(total), type: 'number', unit: 'Ω', steps: [k('drill.e.series.sum'), ...sum] };
    const volts = pick(rng, [12, 24, 48, 60, 230]);
    const amps = volts / total;
    if (level === 2) {
      return solve([k('drill.e.series.I', { list, u: `${volts} V` })], amps, 'A', [k('drill.e.series.sum'), ...sum, k('drill.e.series.same')], `I = \\frac{U}{R} = \\frac{${volts}\\,${V}}{${total}\\,${OHM}}`, A);
    }
    return solve(
      [k('drill.e.series.U1', { r1: `${rs[0]} Ω`, r2: `${rs[1]} Ω`, u: `${volts} V` })],
      (volts * rs[0]) / total,
      'V',
      [k('drill.e.series.sum'), ...sum, k('drill.e.series.share')],
      `U_1 = U \\cdot \\frac{R_1}{R} = ${volts}\\,${V} \\cdot \\frac{${rs[0]}}{${total}}`,
      V
    );
  }
};

const parallel: DrillDef = {
  id: 'parallel',
  group: 'electric',
  make(rng, level) {
    let a = 0;
    let b = 0;
    do {
      a = pick(rng, RESISTORS);
      b = pick(rng, RESISTORS);
    } while (level !== 2 && !exact((a * b) / (a + b)));
    const two = (a * b) / (a + b);
    const pair = (x: number, y: number) => `\\frac{${x} \\cdot ${y}}{${x} + ${y}}\\,${OHM}`;
    if (level === 1) return solve([k('drill.e.parallel.two', { r1: `${a} Ω`, r2: `${b} Ω` })], two, 'Ω', [k('drill.e.parallel.product')], `R = \\frac{R_1 \\cdot R_2}{R_1 + R_2} = ${pair(a, b)}`, OHM);
    const c = pick(rng, RESISTORS);
    if (level === 2) {
      const g = 1 / a + 1 / b + 1 / c;
      return solve(
        [k('drill.e.parallel.three', { r1: `${a} Ω`, r2: `${b} Ω`, r3: `${c} Ω` })],
        1 / g,
        'Ω',
        [k('drill.e.parallel.inverse'), ...lines(`\\frac{1}{R} = \\frac{1}{${a}} + \\frac{1}{${b}} + \\frac{1}{${c}} \\approx ${num(Number(g.toPrecision(4)))}`), k('drill.e.parallel.flip')],
        `R = \\frac{1}{${num(Number(g.toPrecision(4)))}}`,
        OHM
      );
    }
    return solve(
      [k('drill.e.parallel.mixed', { r1: `${c} Ω`, r2: `${a} Ω`, r3: `${b} Ω` })],
      c + two,
      'Ω',
      [k('drill.e.parallel.first'), ...lines(`R_{23} = ${pair(a, b)} = ${u(two, OHM)}`), k('drill.e.parallel.then')],
      `R = R_1 + R_{23} = ${c}\\,${OHM} + ${u(two, OHM)}`,
      OHM
    );
  }
};

// ---------- Power and energy ----------

const power: DrillDef = {
  id: 'power',
  group: 'electric',
  make(rng, level) {
    if (level === 1) {
      const volts = pick(rng, [5, 12, 24, 48, 230]);
      const amps = int(rng, 1, 16);
      const watts = volts * amps;
      if (rng() < 0.5) return solve([k('drill.e.power.P', { u: `${volts} V`, i: `${amps} A` })], watts, 'W', [k('drill.e.power.ui')], `P = U \\cdot I = ${volts}\\,${V} \\cdot ${amps}\\,${A}`, W);
      return solve([k('drill.e.power.I', { u: `${volts} V`, p: `${watts} W` })], amps, 'A', [k('drill.e.power.ui')], `I = \\frac{P}{U} = \\frac{${watts}\\,${W}}{${volts}\\,${V}}`, A);
    }
    if (level === 2) {
      const r = pick(rng, RESISTORS);
      if (rng() < 0.5) {
        const volts = pick(rng, [12, 24, 48, 60, 230]);
        return solve([k('drill.e.power.UR', { u: `${volts} V`, r: `${r} Ω` })], volts ** 2 / r, 'W', [k('drill.e.power.u2r')], `P = \\frac{U^2}{R} = \\frac{(${volts}\\,${V})^2}{${r}\\,${OHM}}`, W);
      }
      const amps = int(rng, 1, 40) / 10;
      return solve([k('drill.e.power.IR', { i: `${num(amps)} A`, r: `${r} Ω` })], amps ** 2 * r, 'W', [k('drill.e.power.i2r')], `P = I^2 \\cdot R = (${num(amps)}\\,${A})^2 \\cdot ${r}\\,${OHM}`, W);
    }
    const full = pick(rng, [12, 24, 230]);
    const watts = pick(rng, [20, 40, 60, 100, 150, 500, 1000, 2000]);
    const kind = int(rng, 0, 2);
    if (kind === 0) return solve([k('drill.e.power.R', { u: `${full} V`, p: `${watts} W` })], full ** 2 / watts, 'Ω', [k('drill.e.power.u2r')], `R = \\frac{U^2}{P} = \\frac{(${full}\\,${V})^2}{${watts}\\,${W}}`, OHM);
    if (kind === 1) {
      const r = pick(rng, RESISTORS);
      const p = pick(rng, [1, 2, 5, 10, 20, 50, 100]);
      return solve([k('drill.e.power.Umax', { r: `${r} Ω`, p: `${p} W` })], Math.sqrt(p * r), 'V', [k('drill.e.power.u2r'), k('drill.e.power.root')], `U = \\sqrt{P \\cdot R} = \\sqrt{${p}\\,${W} \\cdot ${r}\\,${OHM}}`, V);
    }
    const low = full / 2;
    return solve(
      [k('drill.e.power.lower', { p: `${watts} W`, u: `${full} V`, u2: `${low} V` })],
      watts / 4,
      'W',
      [k('drill.e.power.sameR'), ...lines(`R = \\frac{U^2}{P} = \\frac{(${full}\\,${V})^2}{${watts}\\,${W}}`), k('drill.e.power.quarter')],
      `P_2 = \\frac{U_2^2}{R} = ${watts}\\,${W} \\cdot \\left(\\frac{${low}}{${full}}\\right)^2`,
      W
    );
  }
};

const energy: DrillDef = {
  id: 'energy-cost',
  group: 'electric',
  make(rng, level) {
    const watts = pick(rng, [60, 100, 140, 200, 400, 800, 1200, 1500, 2000, 2200]);
    const kw = watts / 1000;
    const hours = int(rng, 1, 12);
    if (level === 1) {
      return solve([k('drill.e.energy.W', { p: `${watts} W`, t: hours })], kw * hours, 'kWh', [k('drill.e.energy.kilo'), ...lines(`${watts}\\,${W} = ${num(kw)}\\,${KW}`), k('drill.e.energy.pt')], `W = P \\cdot t = ${num(kw)}\\,${KW} \\cdot ${hours}\\,\\text{h}`, '\\text{kWh}');
    }
    if (level === 2) {
      const days = pick(rng, [7, 30, 365]);
      const cents = pick(rng, [28, 30, 32, 35, 40]);
      const kwh = kw * hours * days;
      return solve(
        [k('drill.e.energy.cost', { p: `${watts} W`, t: hours, days, price: `${cents} ct` })],
        (kwh * cents) / 100,
        '€',
        [k('drill.e.energy.kilo'), ...lines(`W = ${num(kw)}\\,${KW} \\cdot ${hours}\\,\\text{h} \\cdot ${days} = ${num(kwh)}\\,\\text{kWh}`), k('drill.e.energy.price')],
        `K = ${num(kwh)}\\,\\text{kWh} \\cdot ${num(cents / 100)}\\,\\text{€/kWh}`,
        '\\text{€}'
      );
    }
    const minutes = pick(rng, [12, 15, 18, 24, 30, 33, 36, 45, 48]);
    const h = minutes / 60;
    const kwh = Number((kw * h).toFixed(3));
    return solve(
      [k('drill.e.energy.P', { w: `${num(kwh)} kWh`, min: minutes })],
      (kwh / h) * 1000,
      'W',
      [k('drill.e.energy.hours'), ...lines(`t = \\frac{${minutes}}{60}\\,\\text{h} = ${num(h)}\\,\\text{h}`), k('drill.e.energy.wt')],
      `P = \\frac{W}{t} = \\frac{${num(kwh * 1000)}\\,\\text{Wh}}{${num(h)}\\,\\text{h}}`,
      W
    );
  }
};

const efficiency: DrillDef = {
  id: 'efficiency',
  group: 'electric',
  make(rng, level) {
    const eta = int(rng, 14, 19) * 5; // 70 to 95 %
    const inn = int(rng, 2, 50) * 100;
    const out = (inn * eta) / 100;
    if (level === 1) return solve([k('drill.e.eta.eta', { in: `${inn} W`, out: `${num(out)} W` })], eta, '%', [k('drill.e.eta.formula')], `\\eta = \\frac{P_{ab}}{P_{zu}} = \\frac{${num(out)}\\,${W}}{${inn}\\,${W}} = ${num(eta / 100)}`, '\\%');
    if (level === 2) {
      if (rng() < 0.5) return solve([k('drill.e.eta.in', { eta: `${eta} %`, out: `${inn} W` })], inn / (eta / 100), 'W', [k('drill.e.eta.formula')], `P_{zu} = \\frac{P_{ab}}{\\eta} = \\frac{${inn}\\,${W}}{${num(eta / 100)}}`, W);
      return solve([k('drill.e.eta.loss', { eta: `${eta} %`, in: `${inn} W` })], inn - out, 'W', [k('drill.e.eta.formula'), ...lines(`P_{ab} = ${num(eta / 100)} \\cdot ${inn}\\,${W} = ${num(out)}\\,${W}`), k('drill.e.eta.rest')], `P_V = ${inn}\\,${W} - ${num(out)}\\,${W}`, W);
    }
    const eta2 = int(rng, 14, 19) * 5;
    return solve([k('drill.e.eta.chain', { a: `${eta} %`, b: `${eta2} %` })], (eta * eta2) / 100, '%', [k('drill.e.eta.multiply')], `\\eta = ${num(eta / 100)} \\cdot ${num(eta2 / 100)} = ${num((eta * eta2) / 10000)}`, '\\%');
  }
};

// ---------- Wires and cables ----------

export const RHO = 0.0178;
export const KAPPA = 56;
/** Standard cross-sections in mm² and breaker ratings in A. */
export const SIZES = [1.5, 2.5, 4, 6, 10, 16, 25, 35];
export const BREAKERS = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63];
const nextUp = (list: readonly number[], x: number): number | undefined => list.find((s) => s >= x);

const wire: DrillDef = {
  id: 'wire',
  group: 'electric',
  make(rng, level) {
    const area = pick(rng, SIZES.slice(0, 6));
    const l = int(rng, 2, 40) * 5;
    if (level === 1) return solve([k('drill.e.wire.R', { l: `${l} m`, a: `${num(area)} mm²` }), k('drill.e.wire.rho')], (RHO * l) / area, 'Ω', [k('drill.e.wire.formula')], `R = \\frac{\\rho \\cdot l}{A} = \\frac{${RHO} \\cdot ${l}}{${num(area)}}\\,${OHM}`, OHM);
    if (level === 2) {
      return solve(
        [k('drill.e.wire.there', { l: `${l} m`, a: `${num(area)} mm²` }), k('drill.e.wire.rho')],
        (RHO * 2 * l) / area,
        'Ω',
        [k('drill.e.wire.back'), ...lines(`l = 2 \\cdot ${l}\\,${M} = ${2 * l}\\,${M}`), k('drill.e.wire.formula')],
        `R = \\frac{\\rho \\cdot l}{A} = \\frac{${RHO} \\cdot ${2 * l}}{${num(area)}}\\,${OHM}`,
        OHM
      );
    }
    let len = 0;
    let max = 0;
    let need = 0;
    do {
      len = int(rng, 4, 40) * 5;
      max = int(rng, 4, 40) / 20;
      need = (RHO * len) / max;
      // Close to a standard size, rounding on the way would decide the answer.
    } while (need > 34 || need < 0.6 || SIZES.some((s) => Math.abs(s - need) < 0.05));
    const size = nextUp(SIZES, need)!;
    return {
      prompt: [k('drill.e.wire.size', { l: `${len} m`, r: `${num(max)} Ω` }), k('drill.e.wire.rho'), k('drill.e.wire.sizes', { list: SIZES.map(num).join(' · ') })],
      answer: num(size),
      type: 'number',
      unit: 'mm²',
      steps: [k('drill.e.wire.rearrange'), ...lines(`A = \\frac{\\rho \\cdot l}{R} = \\frac{${RHO} \\cdot ${len}}{${num(max)}}\\,${MM2} \\approx ${u(need, MM2)}`), k('drill.e.wire.nextSize'), ...lines(`A = ${num(size)}\\,${MM2}`)]
    };
  }
};

const drop: DrillDef = {
  id: 'voltage-drop',
  group: 'electric',
  make(rng, level) {
    const area = pick(rng, level === 3 ? [2.5, 4, 6, 10, 16] : [1.5, 2.5, 4, 6]);
    const l = int(rng, 2, 12) * 5;
    const i = pick(rng, [6, 10, 13, 16, 20]);
    const given = { l: `${l} m`, a: `${num(area)} mm²`, i: `${i} A` };
    if (level === 3) {
      const cos = pick(rng, [0.8, 0.85, 0.9, 1]);
      const value = (Math.sqrt(3) * l * i * cos) / (KAPPA * area);
      return solve([k('drill.e.drop.three', { ...given, cos: num(cos) }), k('drill.e.drop.kappa')], value, 'V', [k('drill.e.drop.formula3')], `\\Delta U = \\frac{\\sqrt{3} \\cdot l \\cdot I \\cdot \\cos\\varphi}{\\kappa \\cdot A} = \\frac{\\sqrt{3} \\cdot ${l} \\cdot ${i} \\cdot ${num(cos)}}{${KAPPA} \\cdot ${num(area)}}\\,${V}`, V);
    }
    const value = (2 * l * i) / (KAPPA * area);
    const work = `\\Delta U = \\frac{2 \\cdot l \\cdot I}{\\kappa \\cdot A} = \\frac{2 \\cdot ${l} \\cdot ${i}}{${KAPPA} \\cdot ${num(area)}}\\,${V}`;
    if (level === 1) return solve([k('drill.e.drop.volts', given), k('drill.e.drop.kappa')], value, 'V', [k('drill.e.drop.formula')], work, V);
    return solve([k('drill.e.drop.percent', given), k('drill.e.drop.kappa')], (value / 230) * 100, '%', [k('drill.e.drop.formula'), ...lines(`${work} \\approx ${u(value, V)}`), k('drill.e.drop.share')], `\\Delta u = \\frac{${num(round2(value))}\\,${V}}{230\\,${V}} \\cdot 100\\,\\%`, '\\%');
  }
};

const load: DrillDef = {
  id: 'load-current',
  group: 'electric',
  make(rng, level) {
    const cos = level === 1 ? 1 : pick(rng, [0.8, 0.85, 0.9, 0.95]);
    const three = level === 3 || (level === 2 && rng() < 0.5);
    let watts = 0;
    let amps = 0;
    do {
      watts = int(rng, three ? 6 : 2, three ? 40 : 14) * 250 * (three ? 2 : 1);
      amps = three ? watts / (Math.sqrt(3) * 400 * cos) : watts / (230 * cos);
    } while (level === 3 && (amps > 62 || BREAKERS.some((b) => Math.abs(b - amps) < 0.15)));
    const formula = three
      ? `I = \\frac{P}{\\sqrt{3} \\cdot U \\cdot \\cos\\varphi} = \\frac{${watts}\\,${W}}{\\sqrt{3} \\cdot 400\\,${V} \\cdot ${num(cos)}}`
      : `I = \\frac{P}{U \\cdot \\cos\\varphi} = \\frac{${watts}\\,${W}}{230\\,${V} \\cdot ${num(cos)}}`;
    const step = k(three ? 'drill.e.load.three' : 'drill.e.load.one');
    const given = { p: `${watts} W`, cos: num(cos) };
    if (level < 3) return solve([k(three ? 'drill.e.load.I3' : 'drill.e.load.I1', given)], amps, 'A', [step], formula, A);
    const breaker = nextUp(BREAKERS, amps)!;
    return {
      prompt: [k('drill.e.load.breaker', given), k('drill.e.load.ratings', { list: BREAKERS.join(' · ') })],
      answer: String(breaker),
      type: 'number',
      unit: 'A',
      steps: [step, ...lines(`${formula} \\approx ${u(amps, A)}`), k('drill.e.load.next'), ...lines(`I_n = ${breaker}\\,${A}`)]
    };
  }
};

// ---------- Alternating voltage ----------

const sine: DrillDef = {
  id: 'sine',
  group: 'electric',
  make(rng, level) {
    if (level === 1) {
      const f = pick(rng, [10, 20, 25, 40, 50, 60, 100, 125, 200, 250, 400, 500]);
      const ms = 1000 / f;
      if (rng() < 0.5) return solve([k('drill.e.sine.T', { f: `${f} Hz` })], ms, 'ms', [k('drill.e.sine.inverse')], `T = \\frac{1}{f} = \\frac{1}{${f}\\,\\text{Hz}} = \\frac{1000}{${f}}\\,\\text{ms}`, '\\text{ms}');
      const even = pick(rng, [2, 2.5, 4, 5, 8, 10, 20, 25, 40, 50]);
      return solve([k('drill.e.sine.f', { t: `${num(even)} ms` })], 1000 / even, 'Hz', [k('drill.e.sine.inverse')], `f = \\frac{1}{T} = \\frac{1000}{${num(even)}}\\,\\text{Hz}`, '\\text{Hz}');
    }
    const eff = pick(rng, [12, 24, 48, 110, 230, 400]);
    const peak = eff * Math.SQRT2;
    if (level === 2) {
      if (rng() < 0.5) return solve([k('drill.e.sine.peak', { u: `${eff} V` })], peak, 'V', [k('drill.e.sine.root')], `\\hat{u} = \\sqrt{2} \\cdot U = \\sqrt{2} \\cdot ${eff}\\,${V}`, V);
      const top = pick(rng, [10, 17, 34, 60, 100, 155, 325, 566]);
      return solve([k('drill.e.sine.eff', { u: `${top} V` })], top / Math.SQRT2, 'V', [k('drill.e.sine.root')], `U = \\frac{\\hat{u}}{\\sqrt{2}} = \\frac{${top}\\,${V}}{\\sqrt{2}}`, V);
    }
    const top = pick(rng, [10, 20, 50, 100, 325]);
    const t = pick(rng, [1, 1.5, 2, 2.5, 3, 4, 6, 7, 8]);
    const angle = 2 * Math.PI * 50 * (t / 1000);
    return solve(
      [k('drill.e.sine.moment', { u: `${top} V`, t: `${num(t)} ms` }), k('drill.e.sine.radians')],
      top * Math.sin(angle),
      'V',
      [k('drill.e.sine.omega'), ...lines(`\\omega t = 2\\pi \\cdot 50\\,\\text{Hz} \\cdot ${num(t / 1000)}\\,\\text{s} \\approx ${num(Number(angle.toFixed(3)))}`), k('drill.e.sine.insert')],
      `u = \\hat{u} \\cdot \\sin(\\omega t) = ${top}\\,${V} \\cdot \\sin(${num(Number(angle.toFixed(3)))})`,
      V
    );
  }
};

export const ELECTRIC_DRILLS: DrillDef[] = [prefixes, series, parallel, power, energy, efficiency, wire, drop, load, sine];
