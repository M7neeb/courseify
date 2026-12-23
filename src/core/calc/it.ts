// Tools for IT: number systems, addresses and logic, with the way as it is written in an exam.

import { ipText, subnetInfo, bitsSplit } from '../subnet.ts';
import type { Lang } from './fraction.ts';
import { pick, type Answer, type Field, type Step, type Tool, type Wrong } from './way.ts';

const SUB = { bin: 2, oct: 8, dec: 10, hex: 16 } as const;
type Base = keyof typeof SUB;
const DIGITS: Record<Base, RegExp> = { bin: /^[01]+$/, oct: /^[0-7]+$/, dec: /^\d+$/, hex: /^[0-9a-f]+$/i };
const BASES: Field['options'] = [
  { id: 'dec', de: 'Dezimal', en: 'Decimal' },
  { id: 'bin', de: 'Dual', en: 'Binary' },
  { id: 'hex', de: 'Hexadezimal', en: 'Hexadecimal' },
  { id: 'oct', de: 'Oktal', en: 'Octal' }
];
const name = (b: Base, lang: Lang) => BASES!.find((x) => x.id === b)![lang];
const clean = (s: string) => s.replace(/[\s_.]/g, '').replace(/^0[xb]/i, '');
/** Digits in groups from the right. */
export const grouped = (s: string, n = 4): string => s.replace(new RegExp(`\\B(?=(.{${n}})+$)`, 'g'), ' ');
const text = (digits: string, b: Base) => `\\text{${b === 'bin' ? grouped(digits) : digits.toUpperCase()}}_{${SUB[b]}}`;
const missing = (field: string, lang: Lang): Wrong => ({ field, why: pick(lang, 'Hier fehlt etwas.', 'Something is missing here.') });

const bases: Tool = {
  id: 'bases',
  sign: '0x',
  shelf: 'it',
  de: 'Zahlensysteme umrechnen',
  en: 'Convert number systems',
  about: { de: 'Dual, Hexadezimal, Dezimal und Oktal', en: 'Binary, hexadecimal, decimal and octal' },
  words: 'dualzahl binär binary hex oktal umwandeln stellenwert restwertverfahren dezimal zahlensystem',
  fields: [{ id: 'n', label: { de: 'Zahl', en: 'Number' }, start: '202', kind: 'text' }, { id: 'from', label: { de: 'Zahlensystem', en: 'Number system' }, start: 'dec', kind: 'choice', options: BASES }],
  rows: [['n', 'from']],
  solve(values, lang): Answer {
    const from = (values.from in SUB ? values.from : 'dec') as Base;
    const s = clean(values.n ?? '');
    if (!s) return missing('n', lang);
    if (!DIGITS[from].test(s)) return { field: 'n', why: pick(lang, `Diese Ziffern gibt es im System ${name(from, lang)} nicht.`, `These digits do not exist in ${name(from, lang).toLowerCase()}.`) };
    const v = BigInt(from === 'dec' ? s : `0${{ bin: 'b', oct: 'o', hex: 'x' }[from]}${s}`);
    if (v >= 1n << 48n) return { field: 'n', why: pick(lang, 'Mehr als 48 Bit rechnet dieses Werkzeug nicht.', 'This tool stops at 48 bits.') };
    const bin = v.toString(2);
    const steps: Step[] = [];
    if (from !== 'dec') {
      const b = SUB[from];
      const ds = [...s.replace(/^0+(?=.)/, '')];
      const parts = ds.map((d, i) => ({ d: parseInt(d, 16), p: ds.length - 1 - i })).filter((x) => x.d > 0);
      const lines = parts.length <= 12 ? [`${parts.map((x) => `${x.d} \\cdot ${b}^{${x.p}}`).join(' + ') || '0'}`, `= ${parts.map((x) => String(BigInt(x.d) * BigInt(b) ** BigInt(x.p))).join(' + ') || '0'} = ${v}`] : [`= ${v}`];
      steps.push({ say: pick(lang, `Nach Dezimal: jede Ziffer mal ihren Stellenwert (${b} hoch Stelle, rechts mit 0 beginnen)`, `To decimal: each digit times its place value (${b} to the power of the place, starting with 0 on the right)`), tex: lines });
    }
    if (from !== 'bin' && from !== 'hex' && from !== 'oct') {
      const rows: string[][] = [];
      for (let x = v; x > 0n; x /= 2n) rows.push([`${x} : 2`, `${x / 2n}`, `${x % 2n}`]);
      if (rows.length === 0) rows.push(['0 : 2', '0', '0']);
      steps.push({ say: pick(lang, 'Nach Dual: immer durch 2 teilen, die Reste von unten nach oben lesen', 'To binary: keep dividing by 2 and read the remainders from bottom to top'), table: { head: [pick(lang, 'Rechnung', 'Sum'), pick(lang, 'Ergebnis', 'Result'), pick(lang, 'Rest', 'Remainder')], rows, mark: 2 } });
    } else if (from !== 'bin') {
      const n = from === 'hex' ? 4 : 3;
      steps.push({ say: pick(lang, `Nach Dual: jede Ziffer sind ${n} Bit`, `To binary: each digit is ${n} bits`), mono: [[...s].map((d) => d.toUpperCase().padEnd(n)).join(' '), [...s].map((d) => parseInt(d, 16).toString(2).padStart(n, '0')).join(' ')] });
    }
    const chunks = (n: number) => bin.padStart(Math.ceil(bin.length / n) * n, '0').match(new RegExp(`.{${n}}`, 'g'))!;
    if (from !== 'hex') steps.push({ say: pick(lang, 'Nach Hexadezimal: von rechts immer 4 Bit zusammenfassen', 'To hexadecimal: put 4 bits together from the right'), mono: [chunks(4).join(' '), chunks(4).map((c) => parseInt(c, 2).toString(16).toUpperCase().padEnd(4)).join(' ')] });
    if (from !== 'oct') steps.push({ say: pick(lang, 'Nach Oktal: von rechts immer 3 Bit zusammenfassen', 'To octal: put 3 bits together from the right'), mono: [chunks(3).join(' '), chunks(3).map((c) => parseInt(c, 2).toString(8).padEnd(3)).join(' ')] });
    return { result: (['dec', 'bin', 'hex', 'oct'] as const).filter((b) => b !== from).map((b) => `\\text{${name(b, lang)}: } ${text(v.toString(SUB[b]), b)}`), steps };
  }
};

const WIDTHS: Field['options'] = ['8', '16', '32'].map((n) => ({ id: n, de: `${n} Bit`, en: `${n} bits` }));

const twos: Tool = {
  id: 'twos',
  sign: '±',
  shelf: 'it',
  de: 'Zweierkomplement',
  en: "Two's complement",
  about: { de: 'Negative Zahlen als Bits, hin und zurück', en: 'Negative numbers as bits, there and back' },
  words: 'negative dualzahl vorzeichen invertieren einerkomplement signed twos complement',
  fields: [
    { id: 'way', label: { de: 'Richtung', en: 'Direction' }, start: 'to', kind: 'choice', options: [{ id: 'to', de: 'Zahl in Bits', en: 'Number to bits' }, { id: 'from', de: 'Bits in Zahl', en: 'Bits to number' }] },
    { id: 'n', label: { de: 'Zahl oder Bits', en: 'Number or bits' }, start: '-42', kind: 'text', mode: 'decimal', keys: ['±'] },
    { id: 'w', label: { de: 'Breite', en: 'Width' }, start: '8', kind: 'choice', options: WIDTHS }
  ],
  rows: [['way', 'n', 'w']],
  solve(values, lang): Answer {
    const w = Number(values.w) || 8;
    const s = (values.n ?? '').replace(/[−–]/g, '-').replace(/\s/g, '');
    if (!s) return missing('n', lang);
    const size = 1n << BigInt(w);
    const flip = (b: string) => [...b].map((c) => (c === '0' ? '1' : '0')).join('');
    const pad = (x: bigint) => x.toString(2).padStart(w, '0');
    if (values.way === 'from') {
      if (!/^[01]+$/.test(s) || s.length > w) return { field: 'n', why: pick(lang, `Hier passen nur Nullen und Einsen, höchstens ${w}.`, `Only zeros and ones fit here, ${w} at most.`) };
      const bits = s.padStart(w, '0');
      if (bits[0] === '0') {
        const v = BigInt(`0b${bits}`);
        return { result: [`${v}`], steps: [{ say: pick(lang, 'Das erste Bit ist 0, die Zahl ist also positiv. Ganz normal umrechnen.', 'The first bit is 0, so the number is positive. Convert it as usual.'), mono: [`${grouped(bits)} = ${v}`] }] };
      }
      const v = BigInt(`0b${bits}`);
      const plus = size - v;
      return {
        result: [`-${plus}`],
        steps: [
          { say: pick(lang, 'Das erste Bit ist 1, die Zahl ist also negativ.', 'The first bit is 1, so the number is negative.'), mono: [grouped(bits)] },
          { say: pick(lang, 'Alle Bits umdrehen', 'Flip all bits'), mono: [grouped(flip(bits))] },
          { say: pick(lang, '1 addieren', 'Add 1'), mono: [`${grouped(pad(plus).slice(-w))} = ${plus}`] },
          { say: pick(lang, 'Minus davor', 'Put a minus before it'), mono: [`-${plus}`] }
        ]
      };
    }
    if (!/^[+-]?\d{1,12}$/.test(s)) return { field: 'n', why: pick(lang, 'Hier passt nur eine ganze Zahl.', 'Only a whole number fits here.') };
    const v = BigInt(s);
    const [lo, hi] = [-(size / 2n), size / 2n - 1n];
    if (v < lo || v > hi) return { field: 'n', why: pick(lang, `In ${w} Bit passen nur ${lo} bis ${hi}.`, `Only ${lo} to ${hi} fit into ${w} bits.`) };
    if (v >= 0n) return { result: [`\\text{${grouped(pad(v))}}`], steps: [{ say: pick(lang, `Positiv: nur umrechnen und links mit Nullen auf ${w} Bit auffüllen`, `Positive: just convert and fill with zeros on the left to ${w} bits`), mono: [`${v} = ${grouped(pad(v))}`] }] };
    const plus = pad(-v).slice(-w);
    const bits = pad(size + v);
    return {
      result: [`\\text{${grouped(bits)}}`],
      steps: [
        { say: pick(lang, `Den Betrag in Dual schreiben, mit ${w} Bit`, `Write the size in binary, with ${w} bits`), mono: [`${-v} = ${grouped(plus)}`] },
        { say: pick(lang, 'Alle Bits umdrehen (Einerkomplement)', "Flip all bits (one's complement)"), mono: [grouped(flip(plus))] },
        { say: pick(lang, '1 addieren (Zweierkomplement)', "Add 1 (two's complement)"), mono: [grouped(bits)] },
        { say: pick(lang, `Probe: das erste Bit zählt ${lo}, alle anderen wie immer`, `Check: the first bit counts ${lo}, the others as usual`), mono: [`${lo} + ${BigInt(`0b${bits}`) - size / 2n} = ${v}`] }
      ]
    };
  }
};

const binary: Tool = {
  id: 'binary',
  sign: '1+1',
  shelf: 'it',
  de: 'Dualzahlen addieren',
  en: 'Add binary numbers',
  about: { de: 'Untereinander, mit Übertrag', en: 'In columns, with the carry' },
  words: 'binär addition übertrag überlauf dual rechnen carry overflow',
  fields: [{ id: 'a', label: { de: 'Erste Dualzahl', en: 'First binary number' }, start: '1011', kind: 'text', mode: 'decimal' }, { id: 'b', label: { de: 'Zweite Dualzahl', en: 'Second binary number' }, start: '1110', kind: 'text', mode: 'decimal' }],
  rows: [['a', { tex: '+' }, 'b']],
  solve(values, lang): Answer {
    const got: string[] = [];
    for (const id of ['a', 'b']) {
      const s = clean(values[id] ?? '');
      if (!s) return missing(id, lang);
      if (!/^[01]{1,24}$/.test(s)) return { field: id, why: pick(lang, 'Hier passen nur Nullen und Einsen, höchstens 24.', 'Only zeros and ones fit here, 24 at most.') };
      got.push(s);
    }
    const sum = (parseInt(got[0]!, 2) + parseInt(got[1]!, 2)).toString(2);
    const w = Math.max(sum.length, got[0]!.length, got[1]!.length);
    const [a, b] = got.map((s) => s.padStart(w, '0')) as [string, string];
    const carry = Array<string>(w).fill(' ');
    let c = 0;
    for (let i = w - 1; i >= 0; i--) {
      c = Number(a[i]) + Number(b[i]) + c > 1 ? 1 : 0;
      if (c && i > 0) carry[i - 1] = '1';
    }
    const [x, y] = got.map((s) => parseInt(s, 2)) as [number, number];
    return {
      result: [`\\text{${grouped(sum)}}_2`],
      steps: [
        { say: pick(lang, 'Untereinander schreiben und von rechts addieren. 1 + 1 ist 10: 0 hinschreiben, 1 als Übertrag nach links.', 'Write them below each other and add from the right. 1 + 1 is 10: write 0, carry 1 to the left.'), mono: [`  ${got[0]!.padStart(w)}`, `+ ${got[1]!.padStart(w)}`, `  ${carry.join('')}   ${pick(lang, 'Übertrag', 'carry')}`, `  ${'-'.repeat(w)}`, `  ${sum.padStart(w)}`] },
        { say: pick(lang, 'Probe im Dezimalsystem', 'Check in decimal'), mono: [`${x} + ${y} = ${x + y}`] }
      ]
    };
  }
};

// ---------- addresses ----------

const toInt = (o: readonly number[]) => o.reduce((n, x) => n * 256 + x, 0);
const toOct = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256);
const readIp = (s: string): number[] | null => {
  // The number keys of a German phone have a comma in place of the dot.
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim().replace(/,/g, '.'));
  const o = m?.slice(1).map(Number);
  return o && o.every((x) => x < 256) ? o : null;
};
/** "/26", "26" or "255.255.255.192". */
function readPrefix(s: string): number | null {
  const short = /^\/?\s*(\d{1,2})$/.exec(s.trim());
  if (short) return Number(short[1]) <= 32 ? Number(short[1]) : null;
  const ip = readIp(s);
  if (!ip) return null;
  const bits = ip.map((x) => x.toString(2).padStart(8, '0')).join('');
  return /^1*0*$/.test(bits) ? bits.replace(/0/g, '').length : null;
}
function readNet(values: Record<string, string>, lang: Lang, most = 32): { ip: number[]; prefix: number } | Wrong {
  let [a, p] = [(values.ip ?? '').trim(), (values.prefix ?? '').trim()];
  if (!a) return missing('ip', lang);
  // Both in one field, as it is copied from a sheet.
  if (a.includes('/')) [a, p] = [a.split('/')[0]!, a.split('/')[1]!];
  const ip = readIp(a);
  if (!ip) return { field: 'ip', why: pick(lang, 'Das ist keine IPv4-Adresse. Vier Zahlen von 0 bis 255, mit Punkten.', 'That is no IPv4 address. Four numbers from 0 to 255, with dots.') };
  const prefix = readPrefix(p);
  if (prefix === null) return { field: 'prefix', why: pick(lang, 'Das ist keine Maske. Schreib /26 oder 255.255.255.192.', 'That is no mask. Write /26 or 255.255.255.192.') };
  if (prefix < 1 || prefix > most) return { field: 'prefix', why: pick(lang, `Hier passt /1 bis /${most}.`, `/1 to /${most} fit here.`) };
  return { ip, prefix };
}
const NET_FIELDS = (ip: string, prefix: string): Field[] => [
  { id: 'ip', label: { de: 'IP-Adresse', en: 'IP address' }, start: ip, kind: 'text', mode: 'decimal', keys: ['.', '/'] },
  { id: 'prefix', label: { de: 'Präfix oder Maske', en: 'Prefix or mask' }, start: prefix, kind: 'text', mode: 'decimal', keys: ['.', '/'] }
];

const subnet: Tool = {
  id: 'subnet',
  sign: '/26',
  shelf: 'it',
  de: 'Subnetz berechnen',
  en: 'Work out a subnet',
  about: { de: 'Netz, Broadcast, erste und letzte Adresse', en: 'Network, broadcast, first and last address' },
  words: 'ip ipv4 netzmaske subnetzmaske cidr präfix netzadresse broadcast hosts subnetting netmask prefix',
  fields: NET_FIELDS('192.168.10.77', '/26'),
  rows: [['ip', 'prefix']],
  solve(values, lang): Answer {
    const got = readNet(values, lang);
    if ('why' in got) return got;
    const { ip, prefix } = got;
    const i = subnetInfo(ip, prefix);
    const host = 32 - prefix;
    const [mask, net, bc] = [i.mask, i.net, i.bc].map(ipText);
    const steps: Step[] = [
      { say: pick(lang, `Maske: ${prefix} Einsen, dann ${host} Nullen`, `Mask: ${prefix} ones, then ${host} zeros`), mono: [bitsSplit(i.mask, prefix), mask!] },
      { say: pick(lang, 'Adresse in Bits. Links vom Strich steht das Netz, rechts der Host.', 'The address in bits. Left of the bar is the network, right the host.'), mono: [bitsSplit(ip, prefix)] },
      { say: pick(lang, 'Alle Hostbits auf 0: das ist die Netzadresse', 'All host bits 0: that is the network address'), mono: [bitsSplit(i.net, prefix), net!] }
    ];
    if (host >= 1) steps.push({ say: pick(lang, 'Alle Hostbits auf 1: das ist der Broadcast', 'All host bits 1: that is the broadcast'), mono: [bitsSplit(i.bc, prefix), bc!] });
    const part = i.mask.findIndex((x) => x < 255);
    if (part >= 0 && host > 0) steps.push({ say: pick(lang, `Der schnelle Weg: 256 − ${i.mask[part]} = ${256 - i.mask[part]!}. In diesen Sprüngen beginnt im ${part + 1}. Block ein neues Netz.`, `The quick way: 256 − ${i.mask[part]} = ${256 - i.mask[part]!}. In these jumps a new network starts in block ${part + 1}.`), mono: [`${Math.floor(ip[part]! / (256 - i.mask[part]!)) * (256 - i.mask[part]!)} <= ${ip[part]} < ${(Math.floor(ip[part]! / (256 - i.mask[part]!)) + 1) * (256 - i.mask[part]!)}`] });
    if (host >= 2) steps.push({ say: pick(lang, 'Nutzbare Adressen: ohne Netz und Broadcast', 'Usable addresses: without network and broadcast'), tex: [`2^{${host}} - 2 = ${i.hosts}`] });
    else steps.push({ say: host === 1 ? pick(lang, 'Ein /31 hat nur zwei Adressen. Zwischen zwei Routern dürfen beide benutzt werden.', 'A /31 has only two addresses. Between two routers both may be used.') : pick(lang, 'Ein /32 ist genau eine Adresse.', 'A /32 is exactly one address.') });
    const row = (de: string, en: string, v: string) => `${pick(lang, de, en)}: ${v}`;
    return {
      result: [],
      words: [row('Netzadresse', 'Network', `${net} /${prefix}`), row('Maske', 'Mask', mask!), ...(host >= 2 ? [row('Erste Adresse', 'First address', ipText(i.first)), row('Letzte Adresse', 'Last address', ipText(i.last)), row('Broadcast', 'Broadcast', bc!), row('Nutzbar', 'Usable', String(i.hosts))] : [])],
      steps
    };
  }
};

const split: Tool = {
  id: 'split',
  sign: '▤',
  shelf: 'it',
  de: 'Netz aufteilen (VLSM)',
  en: 'Split a network (VLSM)',
  about: { de: 'Für jede Abteilung ein passendes Subnetz', en: 'A fitting subnet for each department' },
  words: 'vlsm subnetting abteilungen hosts aufteilen netzplan teilnetze departments',
  fields: [...NET_FIELDS('192.168.0.0', '/24'), { id: 'needs', label: { de: 'Geräte je Netz', en: 'Devices per network' }, start: '50, 20, 10, 2', kind: 'text', mode: 'decimal', keys: [', '], hint: '50, 20, 10, 2' }],
  rows: [['ip', 'prefix'], ['needs']],
  solve(values, lang): Answer {
    const got = readNet(values, lang, 30);
    if ('why' in got) return got;
    const { prefix } = got;
    const start = toInt(subnetInfo(got.ip, prefix).net);
    const words = (values.needs ?? '').split(/[,;.\s]+/).filter(Boolean);
    if (words.length === 0) return missing('needs', lang);
    if (words.length > 16 || words.some((x) => !/^\d{1,8}$/.test(x) || Number(x) < 1)) return { field: 'needs', why: pick(lang, 'Ganze Zahlen mit Komma dazwischen, höchstens 16.', 'Whole numbers with commas between them, 16 at most.') };
    const needs = words.map(Number).sort((a, b) => b - a);
    let next = start;
    const nets = needs.map((n) => {
      const host = Math.max(2, Math.ceil(Math.log2(n + 2)));
      const net = next;
      next += 2 ** host;
      return { n, host, net, size: 2 ** host };
    });
    const room = 2 ** (32 - prefix);
    const used = next - start;
    if (used > room) return { field: 'needs', why: pick(lang, `Das passt nicht: ${used} Adressen gebraucht, ${room} vorhanden.`, `That does not fit: ${used} addresses needed, ${room} there.`) };
    return {
      result: [],
      words: nets.map((x) => `${x.n} ${pick(lang, x.n === 1 ? 'Gerät' : 'Geräte', x.n === 1 ? 'device' : 'devices')}: ${ipText(toOct(x.net))} /${32 - x.host}`),
      steps: [
        { say: pick(lang, 'Mit dem größten Netz beginnen. Netz und Broadcast brauchen zwei Adressen extra, dann auf die nächste Zweierpotenz aufrunden.', 'Start with the largest network. Network and broadcast need two extra addresses, then round up to the next power of two.'), table: { head: [pick(lang, 'Geräte', 'Devices'), '+ 2', pick(lang, 'Netzgröße', 'Size'), pick(lang, 'Präfix', 'Prefix')], rows: nets.map((x) => [`${x.n}`, `${x.n + 2}`, `${x.size}`, `/${32 - x.host}`]), mark: 3 } },
        { say: pick(lang, 'Die Netze lückenlos hintereinander legen', 'Lay the networks one after the other without gaps'), table: { head: [pick(lang, 'Netz', 'Network'), pick(lang, 'Von', 'From'), pick(lang, 'Bis', 'To'), 'Broadcast'], rows: nets.map((x) => [`${ipText(toOct(x.net))}/${32 - x.host}`, ipText(toOct(x.net + 1)), ipText(toOct(x.net + x.size - 2)), ipText(toOct(x.net + x.size - 1))]) } },
        { say: used === room ? pick(lang, 'Damit ist das Netz ganz vergeben.', 'That uses up the whole network.') : pick(lang, `Frei bleiben ${room - used} Adressen ab ${ipText(toOct(next))}.`, `${room - used} addresses from ${ipText(toOct(next))} on stay free.`) }
      ]
    };
  }
};

// ---------- logic ----------

type Logic = { t: 'var'; n: string } | { t: 'const'; v: boolean } | { t: 'not'; a: Logic } | { t: 'and' | 'or' | 'xor'; a: Logic; b: Logic };

/** NOT before AND before XOR before OR. Null when it cannot be read. */
export function readLogic(src: string): Logic | null {
  const toks = src
    .replace(/\b(und|and)\b|∧|&&?|·|\*/gi, ' & ')
    .replace(/\b(xor)\b|⊕|\^/gi, ' # ')
    .replace(/\b(oder|or)\b|∨|\|\|?|\+/gi, ' | ')
    .replace(/\b(nicht|not)\b|¬|~/gi, ' ! ')
    .match(/[a-z]\w*|[01]|[&#|!()]|\S/gi);
  if (!toks || toks.length > 200) return null;
  let i = 0;
  const level = (op: string, t: 'and' | 'or' | 'xor', next: () => Logic | null) => (): Logic | null => {
    let a = next();
    while (a && toks[i] === op) {
      i++;
      const b = next();
      a = b && { t, a, b };
    }
    return a;
  };
  const one = (): Logic | null => {
    const k = toks[i++];
    if (k === '!') {
      const a = one();
      return a && { t: 'not', a };
    }
    if (k === '(') {
      const a = or();
      return toks[i++] === ')' ? a : null;
    }
    if (k === '0' || k === '1') return { t: 'const', v: k === '1' };
    return k && /^[a-z]$/i.test(k) ? { t: 'var', n: k.toUpperCase() } : null;
  };
  const or: () => Logic | null = level('|', 'or', level('#', 'xor', level('&', 'and', one)));
  const tree = or();
  return tree && i === toks.length ? tree : null;
}
const run = (x: Logic, on: Record<string, boolean>): boolean => {
  if (x.t === 'var') return on[x.n]!;
  if (x.t === 'const') return x.v;
  if (x.t === 'not') return !run(x.a, on);
  const [a, b] = [run(x.a, on), run(x.b, on)];
  return x.t === 'and' ? a && b : x.t === 'or' ? a || b : a !== b;
};
const RANK = { or: 1, xor: 2, and: 3, not: 4, var: 5, const: 5 } as const;
const SIGN = { and: '∧', or: '∨', xor: '⊕' } as const;
const write = (x: Logic): string => {
  const inner = (y: Logic, least: number) => (RANK[y.t] < least ? `(${write(y)})` : write(y));
  if (x.t === 'var') return x.n;
  if (x.t === 'const') return x.v ? '1' : '0';
  if (x.t === 'not') return `¬${inner(x.a, 4)}`;
  return `${inner(x.a, RANK[x.t])} ${SIGN[x.t]} ${inner(x.b, x.t === 'xor' ? 3 : RANK[x.t])}`;
};

const logic: Tool = {
  id: 'logic',
  sign: '∧',
  shelf: 'it',
  de: 'Wahrheitstabelle',
  en: 'Truth table',
  about: { de: 'Für jede Verknüpfung mit UND, ODER, NICHT und XOR', en: 'For any mix of AND, OR, NOT and XOR' },
  words: 'boolesche algebra schaltnetz gatter und oder nicht xor logik digitaltechnik disjunktive normalform dnf boolean gate logic',
  fields: [{ id: 'f', label: { de: 'Ausdruck', en: 'Expression' }, start: 'A UND (B ODER NICHT C)', kind: 'text', keys: ['∧', '∨', '¬', '⊕', '(', ')'], hint: 'A UND (B ODER NICHT C)' }],
  rows: [['f']],
  solve(values, lang): Answer {
    if (!(values.f ?? '').trim()) return missing('f', lang);
    const tree = readLogic(values.f!);
    if (!tree) return { field: 'f', why: pick(lang, 'Das kann ich nicht lesen. Buchstaben mit UND, ODER, NICHT, XOR und Klammern, zum Beispiel A UND NICHT B.', 'That cannot be read. Letters with AND, OR, NOT, XOR and brackets, for example A AND NOT B.') };
    const names = new Set<string>();
    const parts: Logic[] = [];
    (function walk(x: Logic): void {
      if (x.t === 'var') return void names.add(x.n);
      if (x.t === 'const') return;
      walk(x.a);
      if ('b' in x) walk(x.b);
      if (!parts.some((p) => write(p) === write(x))) parts.push(x);
    })(tree);
    const vars = [...names].sort();
    if (vars.length === 0 || vars.length > 5) return { field: 'f', why: pick(lang, 'Ein bis fünf verschiedene Buchstaben gehen.', 'One to five different letters work.') };
    const rows = Array.from({ length: 2 ** vars.length }, (_, k) => Object.fromEntries(vars.map((v, i) => [v, ((k >> (vars.length - 1 - i)) & 1) === 1])));
    const bit = (b: boolean) => (b ? '1' : '0');
    const ones = rows.filter((r) => run(tree, r));
    const cols = parts.length > 0 ? parts : [tree];
    const steps: Step[] = [
      { say: pick(lang, 'Alle Kombinationen, Teil für Teil bis zum ganzen Ausdruck', 'All combinations, part by part up to the whole expression'), table: { head: [...vars, ...(parts.length > 6 ? [tree] : cols).map(write)], rows: rows.map((r) => [...vars.map((v) => bit(r[v]!)), ...(parts.length > 6 ? [tree] : cols).map((p) => bit(run(p, r)))]), mark: vars.length + (parts.length > 6 ? 1 : cols.length) - 1 } }
    ];
    const all = ones.length === rows.length;
    if (ones.length === 0 || all) steps.push({ say: all ? pick(lang, 'Immer 1, egal was anliegt.', 'Always 1, whatever goes in.') : pick(lang, 'Immer 0, egal was anliegt.', 'Always 0, whatever goes in.') });
    else if (ones.length <= 8) steps.push({ say: pick(lang, 'Disjunktive Normalform: aus jeder Zeile mit 1 wird eine UND-Verknüpfung', 'Sum of products: each row with 1 becomes one AND'), mono: [ones.map((r) => (vars.length > 1 && ones.length > 1 ? `(${vars.map((v) => (r[v] ? v : `¬${v}`)).join(' ∧ ')})` : vars.map((v) => (r[v] ? v : `¬${v}`)).join(' ∧ '))).join(' ∨ ')] });
    return { result: [], words: [write(tree), pick(lang, `${ones.length} von ${rows.length} Zeilen ergeben 1`, `${ones.length} of ${rows.length} rows give 1`)], steps };
  }
};

export const IT_TOOLS: Tool[] = [subnet, split, bases, twos, binary, logic];
