// Resistors: a network typed as it is spoken ("100 + (220 || 330)"), and the coloured rings.

import { readBands, COLORS, type Band } from '../resistor.ts';
import { fittingUnit, showNumber } from '../formulas/units.ts';
import type { Lang } from './fraction.ts';
import { pick, type Answer, type Field, type Step, type Tool } from './way.ts';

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

export const ELECTRIC_TOOLS: Tool[] = [network, rings];
