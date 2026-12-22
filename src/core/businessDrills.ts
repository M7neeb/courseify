// Business drills: buying and selling prices, VAT, break-even, interest and depreciation, worked
// out the way German vocational schools teach it (a year has 360 days, the month of purchase
// counts in full). drills.ts puts these in its list.

import type { DrillDef, DrillProblem, Line, Rng } from './drills.ts';

type Made = Omit<DrillProblem, 'drill'>;

const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;
const k = (key: string, v?: Record<string, string | number>): Line => (v ? { k: `drill.b.${key}`, v } : { k: `drill.b.${key}` });
/** A calculation with its result below it: one line of both is wider than a small phone. */
const work = (sum: string, result: string): Line[] => [{ tex: sum }, { tex: result }];
const cents = (x: number): number => Math.round(x * 100 + 1e-7) / 100;
/** 705.6 as "705.60", 720 as "720". */
const money = (x: number): string => (Number.isInteger(cents(x)) ? String(cents(x)) : cents(x).toFixed(2));
const euro = (x: number): string => `${money(x)}\u00a0€`;
const e = (x: number): string => `${money(x)}\\,\\text{€}`;
const pc = (x: number): string => `${x}\u00a0%`;

function answer(prompt: Line, value: number, steps: Line[], unit?: string): Made {
  const even = Math.abs(value - cents(value)) < 1e-7;
  return {
    prompt: even ? [prompt] : [prompt, { k: 'drill.e.round' }],
    answer: money(value),
    type: 'number',
    ...(unit ? { unit } : {}),
    // The unrounded value counts too, a cent more or less does not.
    ...(even ? {} : { tolerance: 0.006 }),
    steps
  };
}

const purchase: DrillDef = {
  id: 'purchase',
  group: 'business',
  make(rng, level) {
    const list = 100 * int(rng, 3, 60);
    const off = pick(rng, [5, 10, 15, 20, 25, 30]);
    const early = pick(rng, [2, 3]);
    const freight = int(rng, 15, 120);
    const target = (list * (100 - off)) / 100;
    const cash = (target * (100 - early)) / 100;
    const base = { list: euro(list), off: pc(off) };
    const first = [k('buy.s.target', { left: 100 - off }), ...work(`${e(list)} \\cdot \\frac{${100 - off}}{100}`, `= ${e(target)}`)];
    if (level === 1) return answer(k('buy.target', base), target, first, '€');
    const second = [k('buy.s.cash', { left: 100 - early }), ...work(`${e(target)} \\cdot \\frac{${100 - early}}{100}`, `= ${e(cash)}`)];
    if (level === 2) return answer(k('buy.cash', { ...base, early: pc(early) }), cash, [...first, ...second], '€');
    return answer(k('buy.landed', { ...base, early: pc(early), freight: euro(freight) }), cash + freight, [...first, ...second, k('buy.s.landed'), ...work(`${e(cash)} + ${e(freight)}`, `= ${e(cash + freight)}`)], '€');
  }
};

const vat: DrillDef = {
  id: 'vat',
  group: 'business',
  make(rng, level) {
    const net = int(rng, 20, 2000);
    const rate = pick(rng, [19, 19, 7]);
    const gross = (net * (100 + rate)) / 100;
    if (level === 1) return answer(k('vat.gross', { net: euro(net), rate: pc(rate) }), gross, [k('vat.s.gross', { all: 100 + rate }), ...work(`${e(net)} \\cdot \\frac{${100 + rate}}{100}`, `= ${e(gross)}`)], '€');
    const back = [k('vat.s.net', { all: 100 + rate }), ...work(`${e(gross)} \\cdot \\frac{100}{${100 + rate}}`, `= ${e(net)}`)];
    if (level === 2) return answer(k('vat.net', { gross: euro(gross), rate: pc(rate) }), net, back, '€');
    return answer(k('vat.tax', { gross: euro(gross), rate: pc(rate) }), gross - net, [...back, k('vat.s.tax'), ...work(`${e(gross)} - ${e(net)}`, `= ${e(gross - net)}`)], '€');
  }
};

const selling: DrillDef = {
  id: 'selling-price',
  group: 'business',
  make(rng, level) {
    const cost = 100 * int(rng, 3, 30);
    const overhead = pick(rng, [10, 15, 20, 25, 30, 40, 50]);
    const profit = pick(rng, [5, 8, 10, 12, 15, 20, 25]);
    const early = pick(rng, [2, 3]);
    const own = (cost * (100 + overhead)) / 100;
    const cash = (own * (100 + profit)) / 100;
    const base = { cost: euro(cost), overhead: pc(overhead) };
    const first = [k('sell.s.own'), ...work(`${e(cost)} \\cdot \\frac{${100 + overhead}}{100}`, `= ${e(own)}`)];
    if (level === 1) return answer(k('sell.own', base), own, first, '€');
    const second = [k('sell.s.cash'), ...work(`${e(own)} \\cdot \\frac{${100 + profit}}{100}`, `= ${e(cash)}`)];
    if (level === 2) return answer(k('sell.cash', { ...base, profit: pc(profit) }), cash, [...first, ...second], '€');
    const target = (cash * 100) / (100 - early);
    return answer(
      k('sell.target', { ...base, profit: pc(profit), early: pc(early) }),
      target,
      [...first, ...second, k('sell.s.target', { left: 100 - early }), ...work(`${e(cash)} \\cdot \\frac{100}{${100 - early}}`, `${Math.abs(target - cents(target)) < 1e-7 ? '=' : '\\approx'} ${e(target)}`)],
      '€'
    );
  }
};

const breakEven: DrillDef = {
  id: 'break-even',
  group: 'business',
  make(rng, level) {
    const margin = int(rng, 4, 40);
    const variable = int(rng, 5, 60);
    const price = variable + margin;
    const pieces = int(rng, 40, 600);
    // From level 2 the fixed costs do not divide evenly, so the last piece has to be counted too.
    const fixed = level === 1 ? margin * pieces : margin * pieces - int(rng, 1, margin - 1);
    const values = { price: euro(price), variable: euro(variable), fixed: euro(fixed) };
    const first = [k('even.s.margin'), ...work(`${e(price)} - ${e(variable)}`, `= ${e(margin)}`)];
    if (level < 3) {
      const exact = fixed / margin;
      return {
        prompt: [k('even.pieces', values)],
        answer: String(pieces),
        type: 'int',
        steps: [...first, k('even.s.pieces'), ...work(`\\frac{${e(fixed)}}{${e(margin)}}`, `${Number.isInteger(cents(exact)) && exact === pieces ? '=' : '\\approx'} ${money(exact)}`), ...(level === 2 ? [k('even.s.up', { n: pieces })] : [])]
      };
    }
    const count = pieces + int(rng, 10, 300);
    const all = count * margin;
    return answer(k('even.profit', { ...values, count }), all - fixed, [...first, k('even.s.all', { count }), ...work(`${count} \\cdot ${e(margin)}`, `= ${e(all)}`), k('even.s.profit'), ...work(`${e(all)} - ${e(fixed)}`, `= ${e(all - fixed)}`)], '€');
  }
};

const interest: DrillDef = {
  id: 'interest',
  group: 'business',
  make(rng, level) {
    const sum = 100 * int(rng, 10, 200);
    const rate = pick(rng, [1.5, 2, 2.5, 3, 4, 5, 6, 8]);
    if (level === 1) {
      const years = int(rng, 2, 6);
      const z = (sum * rate * years) / 100;
      return answer(k('interest.years', { sum: euro(sum), rate: pc(rate), years }), z, [k('interest.s.years'), ...work(`\\frac{${money(sum)} \\cdot ${rate} \\cdot ${years}}{100}`, `= ${e(z)}`)], '€');
    }
    if (level === 2) {
      const days = pick(rng, [20, 30, 45, 60, 72, 75, 90, 100, 120, 144, 150, 240, 270]);
      const z = (sum * rate * days) / 36000;
      return answer(k('interest.days', { sum: euro(sum), rate: pc(rate), days }), z, [k('interest.s.days'), ...work(`\\frac{${money(sum)} \\cdot ${rate} \\cdot ${days}}{100 \\cdot 360}`, `${Math.abs(z - cents(z)) < 1e-7 ? '=' : '\\approx'} ${e(z)}`)], '€');
    }
    const early = pick(rng, [1, 2, 3]);
    const within = pick(rng, [7, 8, 10, 14]);
    const due = pick(rng, [30, 40, 45, 60]);
    const yearly = (early / (100 - early)) * (360 / (due - within)) * 100;
    return answer(
      k('interest.early', { early: pc(early), within, due }),
      yearly,
      [
        k('interest.s.credit', { early, left: 100 - early }),
        k('interest.s.gap'),
        ...work(`${due} - ${within}`, `= ${due - within}`),
        k('interest.s.yearly'),
        ...work(`\\frac{${early}}{${100 - early}} \\cdot \\frac{360}{${due - within}} \\cdot 100\\,\\%`, `${Math.abs(yearly - cents(yearly)) < 1e-7 ? '=' : '\\approx'} ${money(yearly)}\\,\\%`)
      ],
      '%'
    );
  }
};

const depreciation: DrillDef = {
  id: 'depreciation',
  group: 'business',
  make(rng, level) {
    const life = pick(rng, [3, 4, 5, 6, 8, 10, 13]);
    const yearly = 12 * int(rng, 10, 200);
    const cost = life * yearly;
    const base = { cost: euro(cost), life };
    const first = [k('worth.s.year'), ...work(`\\frac{${e(cost)}}{${life}}`, `= ${e(yearly)}`)];
    if (level === 1) return answer(k('worth.year', base), yearly, first, '€');
    if (level === 2) {
      const after = int(rng, 1, life - 1);
      return answer(k('worth.left', { ...base, after }), cost - after * yearly, [...first, k('worth.s.left', { after }), ...work(`${e(cost)} - ${after} \\cdot ${e(yearly)}`, `= ${e(cost - after * yearly)}`)], '€');
    }
    const month = int(rng, 2, 11);
    const months = 13 - month;
    return answer(k('worth.first', { ...base, month }), (yearly / 12) * months, [...first, k('worth.s.months', { month, months }), ...work(`${e(yearly)} \\cdot \\frac{${months}}{12}`, `= ${e((yearly / 12) * months)}`)], '€');
  }
};

export const BUSINESS_DRILLS: DrillDef[] = [purchase, vat, selling, breakEven, interest, depreciation];
