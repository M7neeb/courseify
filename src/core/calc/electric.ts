// Resistors: a network typed as it is spoken ("100 + (220 || 330)"), and the coloured rings.

import { readBands, COLORS, type Band } from '../resistor.ts';
import { fittingUnit, showNumber } from '../formulas/units.ts';
import { about, readFrac, toNumber, type Lang } from './fraction.ts';
import { pick, type Answer, type Field, type Step, type Tool, type Wrong } from './way.ts';

type Net = { t: 'r'; v: number } | { t: 'row' | 'par'; parts: Net[] };

const SIZE: Record<string, number> = { '': 1, r: 1, k: 1e3, m: 1e6 };

/** "+" for in a row, "||" for side by side, which binds tighter. "4,7k" and "4k7" both work. */
export function readNetwork(src: string): Net | null {
  const toks = src.replace(/Ω|ohm/gi, '').replace(/\|\||∥|\/\//g, '|').match(/\d+(?:[.,]\d+)?\s*[kKmMrR]?\d*|[+|()]|\S/g);
  if (!toks || toks.length > 60) return null;
  let i = 0;
  const one = (): Net | null => {
    const k = toks[i++];
    if (k === '(') {
      const a = row();
      return toks[i++] === ')' ? a : null;
    }
    const m = k && /^(\d+)(?:[.,](\d+))?\s*([kmr]?)(\d*)$/i.exec(k);
    if (!m || (m[4] && (m[2] || !m[3]))) return null;
    const v = Number(`${m[1]}.${m[2] ?? m[4] ?? 0}`) * SIZE[m[3]!.toLowerCase()]!;
    return v > 0 && v <= 1e9 ? { t: 'r', v } : null;
  };
  const many = (op: string, t: 'row' | 'par', next: () => Net | null) => (): Net | null => {
    const parts: Net[] = [];
    do {
      const p = next();
      if (!p) return null;
      if (p.t === t) parts.push(...p.parts);
      else parts.push(p);
    } while (toks[i] === op && ++i);
    return parts.length > 1 ? { t, parts } : parts[0]!;
  };
  const row: () => Net | null = many('+', 'row', many('|', 'par', one));
  const tree = row();
  return tree && i === toks.length ? tree : null;
}

const ohms = (v: number, lang: Lang) => {
  const u = fittingUnit('Ω', v);
  return `${showNumber(v / u.f, lang).replace(',', '{,}').replace(/ · 10\^(-?\d+)/, ' \\cdot 10^{$1}')}\\,${u.id.replace('Ω', '\\Omega').replace(/^([kM])/, '\\text{$1}')}`;
};

const network: Tool = {
  id: 'network',
  sign: 'Ω',
  shelf: 'electric',
  de: 'Widerstände zusammenfassen',
  en: 'Combine resistors',
  about: { de: 'Reihe und parallel, Schritt für Schritt, mit Strom', en: 'In series and parallel, step by step, with the current' },
  words: 'reihenschaltung parallelschaltung gesamtwiderstand ersatzwiderstand gemischte schaltung series parallel total resistance ohm',
  fields: [
    { id: 'net', label: { de: 'Schaltung', en: 'Circuit' }, start: '100 + (220 || 330)', kind: 'text', mode: 'decimal', keys: [' + ', ' || ', '(', ')', 'k'], hint: '100 + (220 || 330)' },
    { id: 'u', label: { de: 'Spannung in V', en: 'Voltage in V' }, start: '12', kind: 'number', optional: true }
  ],
  rows: [['net', 'u']],
  solve(values, lang): Answer {
    if (!(values.net ?? '').trim()) return { field: 'net', why: pick(lang, 'Hier fehlt etwas.', 'Something is missing here.') };
    const tree = readNetwork(values.net!);
    if (!tree) return { field: 'net', why: pick(lang, 'Das kann ich nicht lesen. + ist in Reihe, || ist parallel: 100 + (220 || 330). Auch 4,7k geht.', 'That cannot be read. + is in series, || is in parallel: 100 + (220 || 330). 4.7k works too.') };
    const uText = (values.u ?? '').trim();
    const u = uText === '' ? null : Number(uText.replace(',', '.'));
    if (u !== null && (!Number.isFinite(u) || u <= 0)) return { field: 'u', why: pick(lang, 'Das ist keine Spannung.', "That isn't a voltage.") };
    const steps: Step[] = [];
    let n = 0;
    const value = (x: Net): { v: number; name: string } => {
      if (x.t === 'r') return { v: x.v, name: ohms(x.v, lang) };
      const parts = x.parts.map(value);
      const v = x.t === 'row' ? parts.reduce((s, p) => s + p.v, 0) : 1 / parts.reduce((s, p) => s + 1 / p.v, 0);
      const own = x === tree ? 'R_{\\text{ges}}' : `R_{${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[n++] ?? n}}`;
      if (x.t === 'row') steps.push({ say: pick(lang, 'In Reihe: einfach addieren', 'In series: just add'), tex: [`${own} = ${parts.map((p) => p.name).join(' + ')} = ${ohms(v, lang)}`] });
      else if (parts.length === 2) steps.push({ say: pick(lang, 'Zwei parallel: Produkt durch Summe', 'Two in parallel: product over sum'), tex: [`${own} = \\frac{${parts.map((p) => p.name).join(' \\cdot ')}}{${parts.map((p) => p.name).join(' + ')}} = ${ohms(v, lang)}`] });
      else steps.push({ say: pick(lang, 'Mehrere parallel: die Kehrwerte addieren', 'Several in parallel: add the reciprocals'), tex: [`\\frac{1}{${own}} = ${parts.map((p) => `\\frac{1}{${p.name}}`).join(' + ')}`, `${own} = ${ohms(v, lang)}`] });
      return { v, name: ohms(v, lang) };
    };
    const total = value(tree).v;
    if (steps.length === 0) steps.push({ say: pick(lang, 'Nur ein Widerstand', 'Only one resistor'), tex: [`R_{\\text{ges}} = ${ohms(total, lang)}`] });
    const result = [`R_{\\text{ges}} = ${ohms(total, lang)}`];
    if (u !== null) {
      const [i, p] = [u / total, (u * u) / total];
      const unit = (g: 'A' | 'W', v: number) => {
        const f = fittingUnit(g, v);
        return `${showNumber(v / f.f, lang).replace(',', '{,}').replace(/ · 10\^(-?\d+)/, ' \\cdot 10^{$1}')}\\,\\text{${f.id.replace('µ', 'μ')}}`;
      };
      const volts = `${showNumber(u, lang).replace(',', '{,}')}\\,\\text{V}`;
      steps.push({ say: pick(lang, 'Strom aus der Quelle', 'Current from the source'), tex: [`I = \\frac{U}{R_{\\text{ges}}} = \\frac{${volts}}{${ohms(total, lang)}} = ${unit('A', i)}`] }, { say: pick(lang, 'Leistung', 'Power'), tex: [`P = U \\cdot I = ${volts} \\cdot ${unit('A', i)} = ${unit('W', p)}`] });
      result.push(`I = ${unit('A', i)}`, `P = ${unit('W', p)}`);
    }
    return { result, steps };
  }
};

const COLOR_NAMES: Record<Band, { de: string; en: string }> = {
  black: { de: 'Schwarz', en: 'Black' },
  brown: { de: 'Braun', en: 'Brown' },
  red: { de: 'Rot', en: 'Red' },
  orange: { de: 'Orange', en: 'Orange' },
  yellow: { de: 'Gelb', en: 'Yellow' },
  green: { de: 'Grün', en: 'Green' },
  blue: { de: 'Blau', en: 'Blue' },
  violet: { de: 'Violett', en: 'Violet' },
  grey: { de: 'Grau', en: 'Grey' },
  white: { de: 'Weiß', en: 'White' },
  gold: { de: 'Gold', en: 'Gold' },
  silver: { de: 'Silber', en: 'Silver' }
};
const colors = (list: readonly Band[]): Field['options'] => list.map((id) => ({ id, ...COLOR_NAMES[id] }));
const DIGIT = COLORS.slice(0, 10);

const rings: Tool = {
  id: 'rings',
  sign: '|||',
  shelf: 'electric',
  de: 'Farbringe am Widerstand',
  en: 'Resistor colour rings',
  about: { de: 'Vier oder fünf Ringe in Ohm', en: 'Four or five rings to ohms' },
  words: 'farbcode widerstand ringe toleranz color code bands tolerance resistor',
  fields: [
    { id: 'r1', label: { de: '1. Ring', en: 'Ring 1' }, start: 'yellow', kind: 'choice', options: colors(DIGIT.slice(1)) },
    { id: 'r2', label: { de: '2. Ring', en: 'Ring 2' }, start: 'violet', kind: 'choice', options: colors(DIGIT) },
    { id: 'r3', label: { de: '3. Ring (nur bei fünf)', en: 'Ring 3 (only with five)' }, start: 'none', kind: 'choice', options: [{ id: 'none', de: 'keiner', en: 'none' }, ...colors(DIGIT)!] },
    { id: 'm', label: { de: 'Faktor', en: 'Factor' }, start: 'red', kind: 'choice', options: colors([...DIGIT.slice(0, 7), 'gold', 'silver']) },
    { id: 't', label: { de: 'Toleranz', en: 'Tolerance' }, start: 'gold', kind: 'choice', options: colors(['brown', 'red', 'green', 'blue', 'violet', 'gold', 'silver']) }
  ],
  rows: [['r1', 'r2', 'r3', 'm', 't']],
  solve(values, lang): Answer {
    const bands = [values.r1, values.r2, ...(values.r3 && values.r3 !== 'none' ? [values.r3] : []), values.m, values.t] as Band[];
    const got = readBands(bands);
    if (!got) return { field: 'r1', why: pick(lang, 'Diese Ringe gibt es so nicht.', 'There is no such set of rings.') };
    const digits = bands.slice(0, -2).map((b) => DIGIT.indexOf(b as (typeof DIGIT)[number]));
    const power = bands.at(-2) === 'gold' ? -1 : bands.at(-2) === 'silver' ? -2 : DIGIT.indexOf(bands.at(-2) as (typeof DIGIT)[number]);
    const tol = String(got.tolerance).replace('.', lang === 'de' ? ',' : '.');
    const say = (b: Band) => COLOR_NAMES[b][lang];
    return {
      result: [`R = ${ohms(got.ohms, lang)} \\pm ${tol.replace(',', '{,}')}\\,\\%`],
      steps: [
        { say: pick(lang, 'Die ersten Ringe sind Ziffern', 'The first rings are digits'), table: { head: bands.slice(0, -2).map(say), rows: [digits.map(String)] } },
        { say: pick(lang, `Der Ring danach ist der Faktor: ${say(bands.at(-2)!)}`, `The next ring is the factor: ${say(bands.at(-2)!)}`), tex: [`${digits.join('')} \\cdot 10^{${power}}\\,\\Omega = ${ohms(got.ohms, lang)}`] },
        { say: pick(lang, `Der letzte Ring ist die Toleranz: ${say(bands.at(-1)!)}, ± ${tol} %`, `The last ring is the tolerance: ${say(bands.at(-1)!)}, ± ${tol} %`), tex: [`${ohms(got.ohms * (1 - got.tolerance / 100), lang)} \\;\\text{${pick(lang, 'bis', 'to')}}\\; ${ohms(got.ohms * (1 + got.tolerance / 100), lang)}`] }
      ]
    };
  }
};

const readPlus = (raw: string | undefined): number | null => {
  const f = readFrac(raw ?? '');
  return f && f.n > 0n ? toNumber(f) : null;
};
const need = (id: string, lang: Lang): Wrong => ({ field: id, why: pick(lang, 'Hier passt nur eine Zahl über 0.', 'Only a number above 0 fits here.') });
const plus = (id: string, de: string, en: string, start: string): Field => ({ id, label: { de, en }, start, kind: 'number', optional: true });
const NEXT = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];

const cable: Tool = {
  id: 'cable',
  sign: 'mm²',
  shelf: 'electric',
  de: 'Leitungsquerschnitt',
  en: 'Size of a cable',
  about: { de: 'Aus Länge, Strom und Spannungsfall, bis zur Normgröße', en: 'From length, current and voltage drop, up to the standard size' },
  words: 'querschnitt spannungsfall leitung kupfer aluminium kabel cross section voltage drop wire copper',
  fields: [plus('l', 'Länge in m (einfach)', 'Length in m (one way)', '25'), plus('i', 'Strom in A', 'Current in A', '16'), plus('u', 'Spannung in V', 'Voltage in V', '230'), plus('p', 'Erlaubter Fall in %', 'Allowed drop in %', '3'), { id: 'm', label: { de: 'Leiter', en: 'Conductor' }, start: '56', kind: 'choice', options: [{ id: '56', de: 'Kupfer (56)', en: 'Copper (56)' }, { id: '35', de: 'Aluminium (35)', en: 'Aluminium (35)' }] }, { id: 'net', label: { de: 'Netz', en: 'Mains' }, start: '1', kind: 'choice', options: [{ id: '1', de: 'Wechselstrom', en: 'Single phase' }, { id: '3', de: 'Drehstrom', en: 'Three phase' }] }],
  rows: [['l', 'i', 'u', 'p'], ['m', 'net']],
  solve(values, lang): Answer {
    const got: Record<string, number> = {};
    for (const id of ['l', 'i', 'u', 'p']) {
      const v = readPlus(values[id]);
      if (v === null) return need(id, lang);
      got[id] = v;
    }
    const { l, i, u, p } = got as Record<'l' | 'i' | 'u' | 'p', number>;
    if (p >= 100) return { field: 'p', why: pick(lang, 'Unter 100 %.', 'Below 100 %.') };
    const kappa = values.m === '35' ? 35 : 56;
    const three = values.net === '3';
    const [factor, sign] = three ? [Math.sqrt(3), '\\sqrt{3}'] : [2, '2'];
    const n = (v: number, places = 3) => about(v, lang, places);
    const drop = (u * p) / 100;
    const area = (factor * l * i) / (kappa * drop);
    const size = NEXT.find((x) => x >= area - 1e-9);
    const steps: Step[] = [
      { say: pick(lang, 'So viel Spannung darf verloren gehen', 'This much voltage may be lost'), tex: [`\\Delta U = ${n(u)}\\,\\text{V} \\cdot ${n(p)}\\,\\% = ${n(drop)}\\,\\text{V}`] },
      { say: three ? pick(lang, 'Querschnitt bei Drehstrom: mit √3', 'Size with three phases: with √3') : pick(lang, 'Querschnitt bei Wechselstrom: hin und zurück, deshalb die 2', 'Size with a single phase: there and back, hence the 2'), tex: [`A = \\frac{${sign} \\cdot l \\cdot I}{\\kappa \\cdot \\Delta U} = \\frac{${sign} \\cdot ${n(l)}\\,\\text{m} \\cdot ${n(i)}\\,\\text{A}}{${kappa}\\,\\frac{\\text{m}}{\\Omega\\,\\text{mm}^2} \\cdot ${n(drop)}\\,\\text{V}} \\approx ${n(area, 2)}\\,\\text{mm}^2`] }
    ];
    if (!size) return { result: [`A \\approx ${n(area, 2)}\\,\\text{mm}^2`], words: [pick(lang, 'Mehr als 240 mm², das legt man als mehrere Leitungen.', 'More than 240 mm², that is laid as several cables.')], steps };
    const real = (factor * l * i) / (kappa * size);
    steps.push(
      { say: pick(lang, 'Die nächste Normgröße', 'The next standard size'), tex: [`${NEXT.slice(0, 8).map((x) => n(x)).join(' \\;\\; ')} \\;\\; \\dots`, `A = ${n(size)}\\,\\text{mm}^2`] },
      { say: pick(lang, 'Probe: der Spannungsfall damit', 'Check: the voltage drop with it'), tex: [`\\Delta U = \\frac{${sign} \\cdot ${n(l)} \\cdot ${n(i)}}{${kappa} \\cdot ${n(size)}} \\approx ${n(real, 2)}\\,\\text{V} \\;\\hat{=}\\; ${n((real / u) * 100, 2)}\\,\\%`] },
      { say: pick(lang, 'Das ist nur der Spannungsfall (cos φ = 1). Ob die Leitung den Strom aushält, hängt von der Verlegeart ab und steht in der Tabelle der VDE 0298-4. Der größere Wert zählt.', 'This is the voltage drop only (cos φ = 1). Whether the cable carries the current depends on how it is laid and stands in the table of VDE 0298-4. The larger value counts.') }
    );
    return { result: [`A = ${n(size)}\\,\\text{mm}^2`, `\\Delta U \\approx ${n(real, 2)}\\,\\text{V} \\;(${n((real / u) * 100, 2)}\\,\\%)`], steps };
  }
};

const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
/** The next resistor you can buy that is not smaller. */
export function nextE12(r: number): number {
  const ten = 10 ** Math.floor(Math.log10(r) + 1e-12);
  const found = E12.find((x) => x * ten >= r * (1 - 1e-9));
  return Number(((found ?? 10) * ten).toPrecision(3));
}

const led: Tool = {
  id: 'led',
  sign: 'LED',
  shelf: 'electric',
  de: 'Vorwiderstand für eine LED',
  en: 'Resistor for an LED',
  about: { de: 'Widerstand, nächster Wert zum Kaufen und Leistung', en: 'Resistance, the next value you can buy, and power' },
  words: 'vorwiderstand leuchtdiode e12 reihe led resistor series',
  fields: [plus('u', 'Quelle in V', 'Source in V', '12'), plus('d', 'LED in V', 'LED in V', '2'), plus('i', 'Strom in mA', 'Current in mA', '20'), plus('n', 'LEDs in Reihe', 'LEDs in series', '1')],
  rows: [['u', 'd', 'i', 'n']],
  solve(values, lang): Answer {
    const got: Record<string, number> = {};
    for (const id of ['u', 'd', 'i', 'n']) {
      const v = readPlus(values[id]);
      if (v === null || (id === 'n' && !Number.isInteger(v))) return need(id, lang);
      got[id] = v;
    }
    const { u, d, i, n: many } = got as Record<'u' | 'd' | 'i' | 'n', number>;
    const n = (v: number, places = 3) => about(v, lang, places);
    const rest = u - d * many;
    if (rest <= 1e-9) return { field: 'u', why: pick(lang, `Die Quelle muss mehr als ${n(d * many).replace('{,}', ',')} V haben, sonst leuchtet nichts.`, `The source needs more than ${n(d * many)} V, or nothing lights up.`) };
    const r = rest / (i / 1000);
    const buy = nextE12(r);
    const real = rest / buy;
    const watt = rest * real;
    return {
      result: [`R = ${ohms(r, lang)} \\;\\Rightarrow\\; ${ohms(buy, lang)}`, `P \\approx ${n(watt)}\\,\\text{W}`],
      steps: [
        { say: pick(lang, 'Am Widerstand bleibt, was die LED nicht braucht', 'The resistor takes what the LED does not need'), tex: [`U_R = ${n(u)}\\,\\text{V} - ${many > 1 ? `${many} \\cdot ` : ''}${n(d)}\\,\\text{V} = ${n(rest)}\\,\\text{V}`] },
        { say: pick(lang, 'Ohmsches Gesetz', "Ohm's law"), tex: [`R = \\frac{U_R}{I} = \\frac{${n(rest)}\\,\\text{V}}{${n(i / 1000, 5)}\\,\\text{A}} = ${ohms(r, lang)}`] },
        { say: pick(lang, 'Der nächstgrößere Wert der Reihe E12, damit der Strom nicht zu hoch wird', 'The next larger value of the E12 series, so that the current does not get too high'), tex: [`R = ${ohms(buy, lang)} \\;\\Rightarrow\\; I = \\frac{${n(rest)}\\,\\text{V}}{${ohms(buy, lang)}} \\approx ${n(real * 1000, 1)}\\,\\text{mA}`] },
        { say: watt <= 0.25 ? pick(lang, 'Leistung am Widerstand. Ein normaler mit 0,25 W reicht.', 'Power at the resistor. A normal one with 0.25 W will do.') : pick(lang, 'Leistung am Widerstand. Ein normaler mit 0,25 W reicht nicht.', 'Power at the resistor. A normal one with 0.25 W will not do.'), tex: [`P = U_R \\cdot I \\approx ${n(watt)}\\,\\text{W}`] }
      ]
    };
  }
};

const cost: Tool = {
  id: 'cost',
  sign: 'kWh',
  shelf: 'electric',
  de: 'Stromkosten',
  en: 'Cost of electricity',
  about: { de: 'Was ein Gerät im Jahr kostet', en: 'What a device costs in a year' },
  words: 'energie arbeit kilowattstunde stromverbrauch kosten jahr leistung energy cost consumption year',
  fields: [plus('p', 'Leistung in W', 'Power in W', '120'), plus('h', 'Stunden am Tag', 'Hours a day', '8'), plus('d', 'Tage im Jahr', 'Days a year', '220'), plus('e', 'Preis je kWh in €', 'Price per kWh in €', '0,35')],
  rows: [['p', 'h', 'd', 'e']],
  solve(values, lang): Answer {
    const got: Record<string, number> = {};
    for (const id of ['p', 'h', 'd', 'e']) {
      const v = readPlus(values[id]);
      if (v === null) return need(id, lang);
      got[id] = v;
    }
    const { p, h, d, e } = got as Record<'p' | 'h' | 'd' | 'e', number>;
    if (h > 24) return { field: 'h', why: pick(lang, 'Ein Tag hat 24 Stunden.', 'A day has 24 hours.') };
    if (d > 366) return { field: 'd', why: pick(lang, 'Ein Jahr hat höchstens 366 Tage.', 'A year has 366 days at most.') };
    const n = (v: number, places = 3) => about(v, lang, places);
    const work = (p / 1000) * h * d;
    const money = (v: number) => v.toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }).replace(',', '{,}');
    return {
      result: [`W = ${n(work)}\\,\\text{kWh}`, `K = ${money(work * e)}\\,\\text{€}`],
      steps: [
        { say: pick(lang, 'Leistung in Kilowatt', 'Power in kilowatts'), tex: [`P = \\frac{${n(p)}\\,\\text{W}}{1000} = ${n(p / 1000, 5)}\\,\\text{kW}`] },
        { say: pick(lang, 'Betriebszeit im Jahr', 'Hours in the year'), tex: [`t = ${n(h)}\\,\\text{h} \\cdot ${n(d)} = ${n(h * d)}\\,\\text{h}`] },
        { say: pick(lang, 'Elektrische Arbeit', 'Electrical work'), tex: [`W = P \\cdot t = ${n(p / 1000, 5)}\\,\\text{kW} \\cdot ${n(h * d)}\\,\\text{h} = ${n(work)}\\,\\text{kWh}`] },
        { say: pick(lang, 'Mal den Preis', 'Times the price'), tex: [`K = ${n(work)}\\,\\text{kWh} \\cdot ${n(e, 4)}\\,\\tfrac{\\text{€}}{\\text{kWh}} = ${money(work * e)}\\,\\text{€}`] }
      ]
    };
  }
};

export const ELECTRIC_TOOLS: Tool[] = [network, cable, led, cost, rings];
