// Units a value can be typed in. The first one of each group is the one the formulas count in.

export interface Unit {
  id: string;
  /** How many of the group's first unit this is. */
  f: number;
}

const group = (...list: (string | [string, number])[]): Unit[] => list.map((x) => (typeof x === 'string' ? { id: x, f: 1 } : { id: x[0], f: x[1] }));

export const UNITS = {
  none: group(''),
  '%': group('%'),
  '°': group('°'),
  V: group('V', ['mV', 1e-3], ['µV', 1e-6], ['kV', 1e3]),
  A: group('A', ['mA', 1e-3], ['µA', 1e-6], ['kA', 1e3]),
  Ω: group('Ω', ['mΩ', 1e-3], ['kΩ', 1e3], ['MΩ', 1e6]),
  S: group('S', ['mS', 1e-3], ['µS', 1e-6]),
  W: group('W', ['mW', 1e-3], ['kW', 1e3], ['MW', 1e6]),
  VA: group('VA', ['kVA', 1e3]),
  var: group('var', ['kvar', 1e3]),
  C: group('C', ['mC', 1e-3], ['µC', 1e-6], ['nC', 1e-9], ['Ah', 3600]),
  J: group('J', ['mJ', 1e-3], ['kJ', 1e3], ['MJ', 1e6], ['Wh', 3600], ['kWh', 3.6e6]),
  kWh: group('kWh', ['Wh', 1e-3], ['MWh', 1e3], ['MJ', 1 / 3.6]),
  kW: group('kW', ['W', 1e-3], ['MW', 1e3]),
  '€/kWh': group('€/kWh', ['ct/kWh', 0.01]),
  '€': group('€'),
  s: group('s', ['ms', 1e-3], ['µs', 1e-6], ['min', 60], ['h', 3600]),
  h: group('h', ['min', 1 / 60], ['d', 24]),
  F: group('F', ['mF', 1e-3], ['µF', 1e-6], ['nF', 1e-9], ['pF', 1e-12]),
  H: group('H', ['mH', 1e-3], ['µH', 1e-6]),
  Hz: group('Hz', ['kHz', 1e3], ['MHz', 1e6], ['GHz', 1e9]),
  '1/s': group('1/s'),
  m: group('m', ['mm', 1e-3], ['cm', 1e-2], ['km', 1e3], ['µm', 1e-6], ['nm', 1e-9]),
  mm: group('mm', ['cm', 10], ['m', 1000]),
  cm: group('cm', ['mm', 0.1], ['m', 100]),
  'mm²': group('mm²', ['cm²', 100]),
  'm²': group('m²', ['mm²', 1e-6], ['cm²', 1e-4], ['dm²', 1e-2], ['km²', 1e6]),
  'cm²': group('cm²', ['mm²', 0.01], ['dm²', 100], ['m²', 1e4]),
  'cm³': group('cm³', ['mm³', 1e-3], ['ml', 1], ['l', 1000], ['m³', 1e6]),
  'm³': group('m³', ['cm³', 1e-6], ['dm³', 1e-3], ['l', 1e-3]),
  'Ω·mm²/m': group('Ω·mm²/m'),
  'm/(Ω·mm²)': group('m/(Ω·mm²)'),
  '1/K': group('1/K'),
  K: group('K'),
  '°C': group('°C'),
  kg: group('kg', ['g', 1e-3], ['t', 1e3]),
  N: group('N', ['kN', 1e3]),
  Nm: group('Nm'),
  'N/m': group('N/m', ['N/cm', 100]),
  Pa: group('Pa', ['hPa', 100], ['kPa', 1e3], ['bar', 1e5]),
  'm/s': group('m/s', ['km/h', 1 / 3.6], ['km/s', 1e3]),
  'm/s²': group('m/s²'),
  'kg/m³': group('kg/m³', ['g/cm³', 1000], ['kg/dm³', 1000]),
  'J/(kg·K)': group('J/(kg·K)', ['kJ/(kg·K)', 1000]),
  'kg·m/s': group('kg·m/s'),
  MB: group('MB', ['Byte', 1e-6], ['kB', 1e-3], ['GB', 1e3], ['TB', 1e6], ['KiB', 0.001024], ['MiB', 1.048576], ['GiB', 1073.741824]),
  Byte: group('Byte', ['kB', 1e3], ['MB', 1e6], ['GB', 1e9], ['KiB', 1024], ['MiB', 1048576], ['GiB', 1073741824]),
  'Mbit/s': group('Mbit/s', ['kbit/s', 1e-3], ['Gbit/s', 1e3], ['MB/s', 8]),
  TB: group('TB', ['GB', 1e-3]),
  Bit: group('Bit'),
  px: group('px'),
  a: group('a'),
  d: group('d')
} as const satisfies Record<string, Unit[]>;

export type UnitGroup = keyof typeof UNITS;

export const unitsOf = (g: UnitGroup): readonly Unit[] => UNITS[g];
export const unitIn = (g: UnitGroup, id: string): Unit => unitsOf(g).find((u) => u.id === id) ?? unitsOf(g)[0]!;

/** Units a result is shown in when its own would give a long row of zeros. */
const STEPS = new Set(['kV', 'V', 'mV', 'µV', 'kA', 'A', 'mA', 'µA', 'MΩ', 'kΩ', 'Ω', 'mΩ', 'S', 'mS', 'µS', 'MW', 'kW', 'W', 'mW', 'C', 'mC', 'µC', 'nC', 'MJ', 'kJ', 'J', 'mJ', 'MWh', 'kWh', 'Wh', 's', 'ms', 'µs', 'F', 'mF', 'µF', 'nF', 'pF', 'H', 'mH', 'µH', 'GHz', 'MHz', 'kHz', 'Hz', 'kN', 'N', 'TB', 'GB', 'MB', 'kB', 'Byte', 'Gbit/s', 'Mbit/s', 'kbit/s', 'kVA', 'VA', 'kvar', 'var']);

/** The unit a person would name the value in: 0.0035 A is 3.5 mA, 12 V stays 12 V. */
export function fittingUnit(g: UnitGroup, value: number): Unit {
  const own = unitsOf(g)[0]!;
  const size = Math.abs(value);
  if (size === 0 || !Number.isFinite(size) || (size >= 0.1 && size < 10_000)) return own;
  const fits = unitsOf(g).filter((u) => STEPS.has(u.id) && size / u.f >= 1 && size / u.f < 1000);
  return fits.sort((a, b) => size / a.f - size / b.f)[0] ?? own;
}

/** A number as a pupil writes it: a comma in German, five digits that count, powers of ten at the ends. */
export function showNumber(value: number, lang: string, money = false): string {
  if (!Number.isFinite(value)) return '';
  const locale = lang === 'de' ? 'de-DE' : 'en-GB';
  if (money) return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const size = Math.abs(value);
  if (size !== 0 && (size < 1e-3 || size >= 1e9)) {
    let power = Math.floor(Math.log10(size));
    let front = Number((value / 10 ** power).toPrecision(5));
    if (Math.abs(front) >= 10) (front /= 10), power++;
    return `${front.toLocaleString(locale, { maximumSignificantDigits: 5 })} · 10^${power}`;
  }
  // Past five digits before the comma nothing is rounded away.
  return size >= 1e4 ? value.toLocaleString(locale, { maximumFractionDigits: size >= 1e5 ? 0 : 1, useGrouping: false }) : value.toLocaleString(locale, { maximumSignificantDigits: 5, useGrouping: false });
}
