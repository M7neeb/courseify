// More tools for IT: storage, file rights, IPv6 and floating point.

import { expandIpv6, parseIpv6, shortenIpv6 } from '../ipv6.ts';
import { about, readFrac, sign, text, toNumber, type Lang } from './fraction.ts';
import { grouped } from './it.ts';
import { pick, type Answer, type Field, type Step, type Tool, type Wrong } from './way.ts';

const field = (id: string, de: string, en: string, start: string, optional = false): Field => ({ id, label: { de, en }, start, kind: 'number', ...(optional ? { optional } : {}) });
const comma = (s: string, lang: Lang) => (lang === 'de' ? s.replace('.', ',') : s);
/** A value for a line of text, at most three decimals. */
const plain = (v: number, lang: Lang, places = 3) => comma(String(Number(v.toFixed(places))), lang);

function positive(values: Record<string, string>, ids: string[], lang: Lang, whole = true): Record<string, number> | Wrong {
  const out: Record<string, number> = {};
  for (const id of ids) {
    const raw = (values[id] ?? '').trim();
    const f = readFrac(raw);
    if (!f || sign(f) <= 0 || (whole && f.d !== 1n)) return { field: id, why: raw === '' ? pick(lang, 'Hier fehlt eine Zahl.', 'A number is missing here.') : pick(lang, whole ? 'Eine ganze Zahl über 0.' : 'Eine Zahl über 0.', whole ? 'A whole number above 0.' : 'A number above 0.') };
    out[id] = toNumber(f);
  }
  return out;
}

const image: Tool = {
  id: 'image',
  sign: 'px',
  shelf: 'it',
  de: 'Speicherbedarf eines Bildes',
  en: 'Size of a picture',
  about: { de: 'Pixel mal Farbtiefe, bis MiB und Ladezeit', en: 'Pixels times colour depth, up to MiB and loading time' },
  words: 'bildgröße farbtiefe auflösung pixel mib kib übertragung video datei image size colour depth resolution transfer',
  fields: [field('w', 'Breite in Pixel', 'Width in pixels', '1920'), field('h', 'Höhe in Pixel', 'Height in pixels', '1080'), field('d', 'Farbtiefe in Bit', 'Colour depth in bits', '24'), field('n', 'Anzahl Bilder', 'Number of pictures', '1', true), field('s', 'Leitung in Mbit/s', 'Line in Mbit/s', '50', true)],
  rows: [['w', 'h', 'd', 'n', 's']],
  solve(values, lang): Answer {
    const got = positive(values, ['w', 'h', 'd', ...((values.n ?? '').trim() ? ['n'] : [])], lang);
    if ('why' in got) return got as Wrong;
    const { w, h, d, n = 1 } = got as Record<string, number>;
    let speed = 0;
    if ((values.s ?? '').trim()) {
      const s = positive(values, ['s'], lang, false);
      if ('why' in s) return s as Wrong;
      speed = (s as Record<string, number>).s!;
    }
    const pixels = w! * h!;
    const bits = pixels * d! * n;
    if (bits > 1e18) return { field: 'w', why: pick(lang, 'Das ist mehr, als irgendwer speichert.', 'That is more than anybody stores.') };
    const bytes = bits / 8;
    const steps: Step[] = [
      { say: pick(lang, 'Pixel: Breite mal Höhe', 'Pixels: width times height'), tex: [`${w} \\cdot ${h} = ${pixels}`] },
      { say: pick(lang, 'Bits: jedes Pixel hat so viele wie die Farbtiefe', 'Bits: each pixel has as many as the colour depth'), tex: [`${pixels} \\cdot ${d}${n > 1 ? ` \\cdot ${n}` : ''} = ${bits}\\text{ Bit}`] },
      { say: pick(lang, 'Durch 8 sind es Byte', 'Divided by 8 that is bytes'), tex: [`${bits} : 8 = ${about(bytes, lang)}\\text{ Byte}`] },
      { say: pick(lang, 'Mit 1024: KiB, MiB und GiB', 'With 1024: KiB, MiB and GiB'), tex: [`${about(bytes, lang)} : 1024 \\approx ${about(bytes / 1024, lang, 2)}\\text{ KiB}`, `${about(bytes / 1024, lang, 2)} : 1024 \\approx ${about(bytes / 1024 ** 2, lang, 2)}\\text{ MiB}`, ...(bytes >= 1024 ** 3 ? [`${about(bytes / 1024 ** 2, lang, 2)} : 1024 \\approx ${about(bytes / 1024 ** 3, lang, 2)}\\text{ GiB}`] : [])] },
      { say: pick(lang, 'Mit 1000 (so rechnen Hersteller): MB', 'With 1000 (as manufacturers count): MB'), tex: [`${about(bytes, lang)} : 1\\,000\\,000 \\approx ${about(bytes / 1e6, lang, 2)}\\text{ MB}`] }
    ];
    if (speed) steps.push({ say: pick(lang, 'Übertragen: Bits durch Bits pro Sekunde', 'Sending it: bits divided by bits per second'), tex: [`t = \\frac{${bits}\\text{ Bit}}{${about(speed * 1e6, lang)}\\,\\frac{\\text{Bit}}{\\text{s}}} \\approx ${about(bits / (speed * 1e6), lang)}\\text{ s}`] });
    const size = bytes >= 1024 ** 3 ? `${plain(bytes / 1024 ** 3, lang, 2)} GiB` : bytes >= 1024 ** 2 ? `${plain(bytes / 1024 ** 2, lang, 2)} MiB` : `${plain(bytes / 1024, lang, 2)} KiB`;
    return { result: [], words: [`${pick(lang, 'Größe', 'Size')}: ${size}`, `${pick(lang, 'In Byte', 'In bytes')}: ${plain(bytes, lang)}`, ...(speed ? [`${pick(lang, 'Übertragung', 'Sending')}: ${plain(bits / (speed * 1e6), lang, 2)} s`] : [])], steps };
  }
};

type Raid = '0' | '1' | '5' | '6' | '10';
const RAID: Record<Raid, { least: number; de: string; en: string }> = {
  '0': { least: 2, de: 'Die Daten werden auf alle Platten verteilt. Schnell, aber ohne Schutz.', en: 'The data is spread over all disks. Fast, but without protection.' },
  '1': { least: 2, de: 'Jede Platte hält dieselben Daten.', en: 'Every disk holds the same data.' },
  '5': { least: 3, de: 'Daten verteilt, dazu Paritätsdaten in der Größe einer Platte.', en: 'Data spread out, plus parity data the size of one disk.' },
  '6': { least: 4, de: 'Daten verteilt, dazu Paritätsdaten in der Größe von zwei Platten.', en: 'Data spread out, plus parity data the size of two disks.' },
  '10': { least: 4, de: 'Je zwei Platten sind gespiegelt, die Paare werden zusammengelegt.', en: 'Disks are mirrored in pairs, and the pairs are joined.' }
};

const raid: Tool = {
  id: 'raid',
  sign: 'RAID',
  shelf: 'it',
  de: 'RAID-Kapazität',
  en: 'RAID capacity',
  about: { de: 'Nutzbarer Platz und wie viele Platten ausfallen dürfen', en: 'Usable space and how many disks may fail' },
  words: 'festplatten raid 0 1 5 6 10 ausfallsicherheit parität spiegelung striping mirroring parity disks',
  fields: [{ id: 'level', label: { de: 'Level', en: 'Level' }, start: '5', kind: 'choice', options: (Object.keys(RAID) as Raid[]).sort((a, b) => Number(a) - Number(b)).map((id) => ({ id, de: `RAID ${id}`, en: `RAID ${id}` })) }, field('n', 'Platten', 'Disks', '4'), field('s', 'Größe je Platte in TB', 'Size of each disk in TB', '4')],
  rows: [['level', 'n', 's']],
  solve(values, lang): Answer {
    const level = (values.level && values.level in RAID ? values.level : '5') as Raid;
    const a = positive(values, ['n'], lang);
    if ('why' in a) return a as Wrong;
    const b = positive(values, ['s'], lang, false);
    if ('why' in b) return b as Wrong;
    const [n, s] = [(a as Record<string, number>).n!, (b as Record<string, number>).s!];
    const { least } = RAID[level];
    if (n < least) return { field: 'n', why: pick(lang, `RAID ${level} braucht mindestens ${least} Platten.`, `RAID ${level} needs at least ${least} disks.`) };
    if (n > 1000) return { field: 'n', why: pick(lang, 'Höchstens 1000 Platten.', '1000 disks at most.') };
    if (level === '10' && n % 2) return { field: 'n', why: pick(lang, 'RAID 10 braucht eine gerade Zahl von Platten.', 'RAID 10 needs an even number of disks.') };
    const data = { '0': n, '1': 1, '5': n - 1, '6': n - 2, '10': n / 2 }[level];
    const how = { '0': `${n}`, '1': '1', '5': `(${n} - 1)`, '6': `(${n} - 2)`, '10': `\\frac{${n}}{2}` }[level];
    const fail = { '0': 0, '1': n - 1, '5': 1, '6': 2, '10': 1 }[level];
    const S = about(s, lang);
    const usable = data * s;
    const may = level === '10' ? pick(lang, `1 sicher, bis zu ${n / 2}, wenn es verschiedene Paare trifft`, `1 for sure, up to ${n / 2} if they are in different pairs`) : String(fail);
    return {
      result: [],
      words: [`${pick(lang, 'Nutzbar', 'Usable')}: ${plain(usable, lang)} TB`, `${pick(lang, 'Dürfen ausfallen', 'May fail')}: ${may}`, `${pick(lang, 'Ausnutzung', 'In use')}: ${plain((data / n) * 100, lang, 1)} %`],
      steps: [
        { say: RAID[level][lang] },
        { say: pick(lang, 'Nutzbarer Platz', 'Usable space'), tex: [`${how} \\cdot ${S}\\text{ TB} = ${about(usable, lang)}\\text{ TB}`] },
        { say: pick(lang, 'Eingebaut sind', 'Built in are'), tex: [`${n} \\cdot ${S}\\text{ TB} = ${about(n * s, lang)}\\text{ TB}`, `\\frac{${about(usable, lang)}}{${about(n * s, lang)}} \\approx ${about((data / n) * 100, lang, 1)}\\,\\%`] },
        { say: pick(lang, 'Windows zeigt TiB und schreibt TB, deshalb steht dort weniger', 'Windows shows TiB but writes TB, so it says less there'), tex: [`\\frac{${about(usable, lang)} \\cdot 1000^4}{1024^4} \\approx ${about((usable * 1e12) / 1024 ** 4, lang, 2)}\\text{ TiB}`] },
        { say: pick(lang, 'Ein RAID ersetzt keine Sicherung: Gelöschte Dateien sind auf allen Platten gelöscht.', 'A RAID replaces no backup: deleted files are deleted on every disk.') }
      ]
    };
  }
};

const WHO = [['Besitzer', 'Owner'], ['Gruppe', 'Group'], ['Andere', 'Others']] as const;

const rights: Tool = {
  id: 'chmod',
  sign: '755',
  shelf: 'it',
  de: 'Dateirechte (chmod)',
  en: 'File rights (chmod)',
  about: { de: 'Von 754 zu rwxr-xr-- und zurück', en: 'From 754 to rwxr-xr-- and back' },
  words: 'linux chmod rechte rwx oktal lesen schreiben ausführen permissions read write execute octal',
  fields: [{ id: 'r', label: { de: 'Zahl oder Buchstaben', en: 'Number or letters' }, start: '754', kind: 'text', hint: '754, rwxr-xr--' }],
  rows: [['r']],
  solve(values, lang): Answer {
    // ls -l puts the kind of file in front.
    const s = (values.r ?? '').trim().toLowerCase().replace(/^chmod\s+/, '').replace(/^[-dl](?=[rwx-]{9}$)/, '');
    if (!s) return { field: 'r', why: pick(lang, 'Hier fehlt etwas.', 'Something is missing here.') };
    let digits: number[];
    if (/^0?[0-7]{3}$/.test(s)) digits = [...s.slice(-3)].map(Number);
    else if (/^([r-][w-][x-]){3}$/.test(s)) digits = s.match(/.{3}/g)!.map((p) => (p[0] === 'r' ? 4 : 0) + (p[1] === 'w' ? 2 : 0) + (p[2] === 'x' ? 1 : 0));
    else return { field: 'r', why: pick(lang, 'Drei Ziffern von 0 bis 7 (754) oder neun Zeichen (rwxr-xr--).', 'Three digits from 0 to 7 (754) or nine signs (rwxr-xr--).') };
    const letters = digits.map((d) => `${d & 4 ? 'r' : '-'}${d & 2 ? 'w' : '-'}${d & 1 ? 'x' : '-'}`);
    const words = (d: number) => [d & 4 ? pick(lang, 'lesen', 'read') : '', d & 2 ? pick(lang, 'schreiben', 'write') : '', d & 1 ? pick(lang, 'ausführen', 'execute') : ''].filter(Boolean).join(', ') || pick(lang, 'nichts', 'nothing');
    const name = (i: number) => WHO[i]![lang === 'de' ? 0 : 1];
    return {
      result: [],
      words: [`${pick(lang, 'Als Zahl', 'As a number')}: ${digits.join('')}`, `${pick(lang, 'Als Buchstaben', 'As letters')}: ${letters.join('')}`, ...digits.map((d, i) => `${name(i)}: ${words(d)}`)],
      steps: [
        { say: pick(lang, 'Jedes Recht hat einen Wert: lesen (r) 4, schreiben (w) 2, ausführen (x) 1. Für jede Gruppe addieren.', 'Each right has a value: read (r) 4, write (w) 2, execute (x) 1. Add them for each group.'), table: { head: [pick(lang, 'Wer', 'Who'), 'r = 4', 'w = 2', 'x = 1', pick(lang, 'Summe', 'Sum')], rows: digits.map((d, i) => [name(i), d & 4 ? '4' : '-', d & 2 ? '2' : '-', d & 1 ? '1' : '-', String(d)]), mark: 4 } },
        { say: pick(lang, 'So setzt du sie', 'This is how you set them'), mono: [`chmod ${digits.join('')} ${pick(lang, 'datei', 'file')}`] },
        { say: pick(lang, 'Bei einem Ordner heißt x: hineingehen dürfen.', 'For a folder x means: being allowed to go in.') }
      ]
    };
  }
};

const ipv6: Tool = {
  id: 'ipv6',
  sign: '::',
  shelf: 'it',
  de: 'IPv6-Adresse kürzen',
  en: 'Shorten an IPv6 address',
  about: { de: 'Kurz und ausgeschrieben, mit Regeln', en: 'Short and written out, with the rules' },
  words: 'ipv6 doppelpunkt nullen kürzen ausschreiben hexadezimal zeros shorten expand',
  fields: [{ id: 'ip', label: { de: 'IPv6-Adresse', en: 'IPv6 address' }, start: '2001:0db8:0000:0000:0a00:0000:0000:0001', kind: 'text' }],
  rows: [['ip']],
  solve(values, lang): Answer {
    const raw = (values.ip ?? '').trim().replace(/\/\d+$/, '');
    if (!raw) return { field: 'ip', why: pick(lang, 'Hier fehlt etwas.', 'Something is missing here.') };
    const g = parseIpv6(raw);
    if (!g) return { field: 'ip', why: pick(lang, 'Das ist keine IPv6-Adresse. Acht Gruppen mit je bis zu vier Hexziffern, :: höchstens einmal.', 'That is no IPv6 address. Eight groups of up to four hex digits, :: once at most.') };
    const [long, short] = [expandIpv6(g), shortenIpv6(g)];
    const middle = g.map((x) => x.toString(16)).join(':');
    const kind = g[0] === 0xfe80 ? pick(lang, 'Link-lokal, gilt nur im eigenen Netz', 'Link-local, only valid in its own network') : (g[0]! & 0xfe00) === 0xfc00 ? pick(lang, 'Unique local, wie eine private Adresse', 'Unique local, like a private address') : (g[0]! & 0xff00) === 0xff00 ? pick(lang, 'Multicast, an eine Gruppe', 'Multicast, to a group') : short === '::1' ? pick(lang, 'Loopback, das eigene Gerät', 'Loopback, the device itself') : g[0] === 0x2001 && g[1] === 0xdb8 ? pick(lang, 'Für Beispiele reserviert', 'Reserved for examples') : (g[0]! & 0xe000) === 0x2000 ? pick(lang, 'Öffentlich (Global Unicast)', 'Public (global unicast)') : pick(lang, 'Sonstige', 'Other');
    return {
      result: [],
      words: [`${pick(lang, 'Kurz', 'Short')}: ${short}`, `${pick(lang, 'Ausgeschrieben', 'Written out')}: ${long}`, `${pick(lang, 'Art', 'Kind')}: ${kind}`],
      steps: [
        { say: pick(lang, 'Acht Gruppen mit je 16 Bit', 'Eight groups of 16 bits each'), mono: [long] },
        { say: pick(lang, 'Führende Nullen jeder Gruppe weglassen, eine Null bleibt stehen', 'Drop the leading zeros of each group, one zero stays'), mono: [middle] },
        { say: short.includes('::') ? pick(lang, 'Die längste Reihe von Nullgruppen einmal durch :: ersetzen. Sind zwei gleich lang, die linke.', 'Replace the longest run of zero groups by :: once. If two are equally long, the left one.') : pick(lang, 'Es stehen keine zwei Nullgruppen nebeneinander, also kein ::', 'There are no two zero groups side by side, so no ::'), mono: [short] }
      ]
    };
  }
};

const float: Tool = {
  id: 'float',
  sign: '1.01',
  shelf: 'it',
  de: 'Gleitkommazahl (IEEE 754)',
  en: 'Floating point (IEEE 754)',
  about: { de: 'Eine Kommazahl als 32 Bit: Vorzeichen, Exponent, Mantisse', en: 'A decimal as 32 bits: sign, exponent, mantissa' },
  words: 'ieee754 float single mantisse exponent bias normalisieren kommazahl dual mantissa binary',
  fields: [{ ...field('n', 'Zahl', 'Number', '-6.625'), start: '-6,625' }],
  rows: [[{ tex: 'z =' }, 'n']],
  solve(values, lang): Answer {
    const f = readFrac(values.n ?? '');
    if (!f) return { field: 'n', why: pick(lang, 'Das ist keine Zahl.', "That isn't a number.") };
    const v = toNumber(f);
    const view = new DataView(new ArrayBuffer(4));
    view.setFloat32(0, v);
    const bits = view.getUint32(0).toString(2).padStart(32, '0');
    const hex = view.getUint32(0).toString(16).toUpperCase().padStart(8, '0');
    const [s, e, m] = [bits[0]!, bits.slice(1, 9), bits.slice(9)];
    const shown = `${s} ${e} ${m}`;
    const given = comma(text(f, 'en'), lang);
    if (f.n === 0n) return { result: [], words: [`Bits: ${shown}`, `Hex: ${hex}`], steps: [{ say: pick(lang, 'Die Null hat ein eigenes Muster: alle Bits sind 0.', 'Zero has a pattern of its own: all bits are 0.'), mono: [shown] }] };
    const E = parseInt(e, 2);
    if (E === 0 || E === 255) return { field: 'n', why: pick(lang, 'Diese Zahl ist zu klein oder zu groß für 32 Bit.', 'This number is too small or too large for 32 bits.') };
    const power = E - 127;
    // |z| in binary, exactly as far as 24 digits go.
    const all = `1${m}`;
    const bin = power >= 0 ? (power >= 23 ? all.padEnd(power + 1, '0') : `${all.slice(0, power + 1)}.${all.slice(power + 1)}`) : `0.${'0'.repeat(-power - 1)}${all}`;
    const tidy = bin.includes('.') ? bin.replace(/0+$/, '').replace(/\.$/, '') : bin;
    const back = view.getFloat32(0);
    const exact = back === v && toNumber(f) === v && f.d === 1n ? true : BigInt(Math.round(Math.abs(back) * 2 ** 60)) * f.d === (f.n < 0n ? -f.n : f.n) * 2n ** 60n;
    const steps: Step[] = [
      { say: pick(lang, `Vorzeichen: ${f.n < 0n ? 'negativ, also 1' : 'positiv, also 0'}`, `Sign: ${f.n < 0n ? 'negative, so 1' : 'positive, so 0'}`), mono: [s] },
      { say: pick(lang, 'Den Betrag als Dualzahl schreiben. Vor dem Komma teilen, dahinter immer mal 2 nehmen.', 'Write the size in binary. Divide before the point, keep multiplying by 2 behind it.'), mono: [`${given.replace(/^-/, '')} = ${comma(tidy, lang)}${exact ? '' : ' ...'}`] },
      { say: pick(lang, 'Das Komma verschieben, bis genau eine 1 davor steht', 'Move the point until exactly one 1 stands before it'), mono: [`${comma(`1.${m.replace(/0+$/, '') || '0'}`, lang)} * 2^${power}`] },
      { say: pick(lang, 'Exponent: 127 dazu, dann als 8 Bit', 'Exponent: add 127, then as 8 bits'), mono: [`${power} + 127 = ${E} = ${grouped(e)}`] },
      { say: pick(lang, 'Mantisse: was hinter dem Komma steht, auf 23 Bit aufgefüllt. Die 1 davor wird nicht gespeichert.', 'Mantissa: what stands behind the point, filled up to 23 bits. The 1 before it is not stored.'), mono: [m] },
      { say: pick(lang, 'Zusammensetzen: Vorzeichen, Exponent, Mantisse', 'Put it together: sign, exponent, mantissa'), mono: [shown, `Hex: ${hex}`] }
    ];
    if (!exact) steps.push({ say: pick(lang, 'Die Zahl geht im Dualsystem nicht auf. Gespeichert ist in Wirklichkeit:', 'The number does not end in binary. What is really stored:'), mono: [comma(String(back), lang)] });
    return { result: [], words: [`Bits: ${shown}`, `Hex: ${hex}`], steps };
  }
};

export const MORE_IT: Tool[] = [ipv6, float, image, raid, rights];
