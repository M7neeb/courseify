// More maths tools: areas, tangents, data, chances, vectors, triangles and growth.

import { about, add, div, frac, isOne, isZero, mul, neg, ONE, readFrac, root, sign, sub, tex, texIn, text, toNumber, ZERO, type Frac, type Lang } from './fraction.ts';
import { at, atNum, drawn, isWrong, num, point, poly, readAll, slope, zerosOfPoly } from './maths.ts';
import { pick, windowFor, type Answer, type Step, type Tool, type Wrong } from './way.ts';

const POLY_ROW = [{ tex: 'f(x) =' }, 'a', { tex: 'x^3\\,+' }, 'b', { tex: 'x^2\\,+' }, 'c', { tex: 'x\\,+' }, 'd'];
const signed = (f: Frac, lang: Lang) => ` ${sign(f) < 0 ? '-' : '+'} ${tex(sign(f) < 0 ? neg(f) : f, lang)}`;
const both = (f: Frac, lang: Lang) => (tex(f, lang).includes('frac') ? `${tex(f, lang)} \\approx ${about(toNumber(f), lang)}` : tex(f, lang));
const abs = (f: Frac) => (sign(f) < 0 ? neg(f) : f);

const integral: Tool = {
  id: 'integral',
  sign: '∫',
  shelf: 'maths',
  de: 'Integral und Fläche',
  en: 'Integral and area',
  about: { de: 'Stammfunktion, Integral und die Fläche zur x-Achse', en: 'Antiderivative, integral and the area to the x axis' },
  words: 'stammfunktion integralrechnung flächeninhalt aufleiten hauptsatz antiderivative area',
  fields: [num('a', '0'), num('b', '1'), num('c', '-2'), num('d', '0'), num('u', '0', 'untere Grenze', 'lower limit'), num('o', '3', 'obere Grenze', 'upper limit')],
  rows: [POLY_ROW, [{ tex: 'x =' }, 'u', { tex: '\\text{…}' }, 'o']],
  solve(values, lang): Answer {
    const got = readAll(values, ['a', 'b', 'c', 'd', 'u', 'o'], lang);
    if (isWrong(got)) return got;
    const { u, o } = got;
    if (toNumber(u) >= toNumber(o)) return { field: 'o', why: pick(lang, 'Die obere Grenze muss größer sein als die untere.', 'The upper limit has to be larger than the lower one.') };
    const f = [got.a, got.b, got.c, got.d];
    const F = [...f.map((c, i) => div(c, frac(4 - i))), ZERO];
    const [hi, lo] = [at(F, o), at(F, u)];
    const value = sub(hi, lo);
    const steps: Step[] = [
      { say: pick(lang, 'Stammfunktion: Hochzahl um 1 größer, dann durch die neue Hochzahl teilen', 'Antiderivative: make the power 1 larger, then divide by the new power'), tex: [`f(x) = ${poly(f, lang)}`, `F(x) = ${poly(F, lang)}`] },
      { say: pick(lang, 'Grenzen einsetzen, oben minus unten', 'Put in the limits, upper minus lower'), tex: [`\\int_{${tex(u, lang)}}^{${tex(o, lang)}} f(x)\\,dx = F(${tex(o, lang)}) - F(${tex(u, lang)})`, `= ${tex(hi, lang)} - ${texIn(lo, lang)} = ${both(value, lang)}`] }
    ];
    // The area is not the integral as soon as the curve changes sides.
    const inside = f.every(isZero) ? [] : zerosOfPoly(f, lang).roots.filter((r) => r.v > toNumber(u) + 1e-9 && r.v < toNumber(o) - 1e-9 && Math.sign(atNum(f, r.v - 1e-4)) !== Math.sign(atNum(f, r.v + 1e-4)));
    let area = both(abs(value), lang);
    if (inside.length === 0) steps.push({ say: sign(value) < 0 ? pick(lang, 'Die Kurve liegt unter der x-Achse. Die Fläche ist der Betrag.', 'The curve lies below the x axis. The area is the amount without the minus.') : pick(lang, 'Die Kurve wechselt die Seite der x-Achse nicht. Die Fläche ist gleich dem Integral.', 'The curve does not change sides of the x axis. The area is the integral itself.'), tex: [`A = ${area}`] });
    else {
      const cuts = [{ v: toNumber(u), f: u as Frac | undefined, tex: tex(u, lang) }, ...inside.map((r) => ({ v: r.v, f: r.f, tex: r.f ? r.tex : about(r.v, lang) })), { v: toNumber(o), f: o as Frac | undefined, tex: tex(o, lang) }];
      const exact = cuts.every((c) => c.f);
      const parts = cuts.slice(1).map((c, i) => (exact ? sub(at(F, c.f!), at(F, cuts[i]!.f!)) : null));
      const numbers = cuts.slice(1).map((c, i) => atNum(F, c.v) - atNum(F, cuts[i]!.v));
      area = exact ? both(parts.reduce<Frac>((s, p) => add(s, abs(p!)), ZERO), lang) : `\\approx ${about(numbers.reduce((s, n) => s + Math.abs(n), 0), lang)}`;
      steps.push(
        { say: pick(lang, 'Dazwischen liegt eine Nullstelle, die Kurve wechselt die Seite. Für die Fläche dort teilen:', 'There is a zero in between, the curve changes sides. For the area, split it there:'), tex: [inside.map((r, i) => `x_${i + 1} ${r.f ? '=' : '\\approx'} ${r.f ? r.tex : about(r.v, lang)}`).join(' \\qquad ')] },
        { say: pick(lang, 'Jedes Stück einzeln, das Minus weglassen und addieren', 'Each piece alone, drop the minus and add up'), tex: [...cuts.slice(1).map((c, i) => `A_${i + 1} = \\left| \\int_{${cuts[i]!.tex}}^{${c.tex}} f(x)\\,dx \\right| ${exact ? `= ${tex(abs(parts[i]!), lang)}` : `\\approx ${about(Math.abs(numbers[i]!), lang)}`}`), `A ${exact ? '= ' : ''}${area}`] }
      );
    }
    const pts = [u, o].map((x): [number, number] => [toNumber(x), toNumber(at(f, x))]);
    return { result: [`\\int_{${tex(u, lang)}}^{${tex(o, lang)}} f(x)\\,dx = ${both(value, lang)}`, `A ${area.startsWith('\\approx') ? '' : '= '}${area}`], steps, graph: { functions: [{ expr: drawn(f), label: 'f' }], points: pts, ...windowFor([...pts, ...inside.map((r): [number, number] => [r.v, 0]), [(pts[0]![0] + pts[1]![0]) / 2, atNum(f, (pts[0]![0] + pts[1]![0]) / 2)]]) } };
  }
};

const tangent: Tool = {
  id: 'tangent',
  sign: 't',
  shelf: 'maths',
  de: 'Tangente und Normale',
  en: 'Tangent and normal',
  about: { de: 'Die Gerade, die eine Kurve in einem Punkt berührt', en: 'The line that touches a curve at one point' },
  words: 'steigung ableitung tangentengleichung normale berührpunkt slope derivative',
  fields: [num('a', '0'), num('b', '1'), num('c', '-2'), num('d', '3'), num('x', '2', 'Stelle x', 'place x')],
  rows: [POLY_ROW, [{ tex: 'x_0 =' }, 'x']],
  solve(values, lang): Answer {
    const got = readAll(values, ['a', 'b', 'c', 'd', 'x'], lang);
    if (isWrong(got)) return got;
    const f = [got.a, got.b, got.c, got.d];
    const x = got.x;
    const d1 = slope(f);
    const [y, m] = [at(f, x), at(d1, x)];
    const b = sub(y, mul(m, x));
    const X = tex(x, lang);
    const steps: Step[] = [
      { say: pick(lang, 'Punkt auf der Kurve', 'The point on the curve'), tex: [`f(${X}) = ${tex(y, lang)} \\;\\Rightarrow\\; P${point(X, tex(y, lang))}`] },
      { say: pick(lang, 'Steigung dort: die Ableitung', 'Slope there: the derivative'), tex: [`f'(x) = ${poly(d1, lang)}`, `m = f'(${X}) = ${tex(m, lang)}`] },
      { say: pick(lang, 'Punkt und Steigung einsetzen, nach b auflösen', 'Put in point and slope, solve for b'), tex: [`${tex(y, lang)} = ${tex(m, lang)} \\cdot ${texIn(x, lang)} + b \\;\\Rightarrow\\; b = ${tex(b, lang)}`] },
      { say: pick(lang, 'Tangente', 'Tangent'), tex: [`t(x) = ${poly([m, b], lang)}`] }
    ];
    const result = [`t(x) = ${poly([m, b], lang)}`];
    const functions = [{ expr: drawn(f), label: 'f' }, { expr: drawn([m, b]), label: 't' }];
    if (isZero(m)) steps.push({ say: pick(lang, 'Die Tangente ist waagerecht. Die Normale steht senkrecht und ist keine Funktion.', 'The tangent is level. The normal is upright and no function.'), tex: [`x = ${X}`] });
    else {
      const mn = neg(div(ONE, m));
      const bn = sub(y, mul(mn, x));
      steps.push({ say: pick(lang, 'Normale: steht senkrecht darauf, Steigung ist der negative Kehrwert', 'Normal: at a right angle to it, its slope is minus one over m'), tex: [`m_n = -\\frac{1}{m} = ${tex(mn, lang)}`, `n(x) = ${poly([mn, bn], lang)}`] });
      result.push(`n(x) = ${poly([mn, bn], lang)}`);
      functions.push({ expr: drawn([mn, bn]), label: 'n' });
    }
    const p: [number, number] = [toNumber(x), toNumber(y)];
    return { result, steps, graph: { functions, points: [p], ...windowFor([p, [0, toNumber(b)], [p[0] + 2, p[1]]]) } };
  }
};

/** "2,5; 3; 4" or "2.5 3 4": a comma with a space behind it parts numbers, one without is a decimal sign. */
export function readList(raw: string): Frac[] | null {
  const parts = raw.split(/;|,\s+|\s+/).map((p) => p.trim()).filter(Boolean);
  const list = parts.map(readFrac);
  return list.length > 0 && list.every((x) => x !== null) ? (list as Frac[]) : null;
}

const rootTex = (v: Frac, lang: Lang): { tex: string; exact: boolean } => {
  const { factor, r } = root(v);
  return r === 1n ? { tex: tex(factor, lang), exact: true } : { tex: about(Math.sqrt(toNumber(v)), lang), exact: false };
};

const stats: Tool = {
  id: 'stats',
  sign: 'x̄',
  shelf: 'maths',
  de: 'Mittelwert und Streuung',
  en: 'Mean and spread',
  about: { de: 'Mittelwert, Median, Varianz und Standardabweichung', en: 'Mean, median, variance and standard deviation' },
  words: 'durchschnitt median modus varianz standardabweichung statistik spannweite average mode variance deviation statistics range',
  fields: [{ id: 'list', label: { de: 'Werte', en: 'Values' }, start: '4; 8; 6; 5; 7', kind: 'text', mode: 'decimal', keys: ['; ', '-'], hint: '4; 8; 6; 5; 7' }],
  rows: [['list']],
  solve(values, lang): Answer {
    const raw = values.list ?? '';
    if (!raw.trim()) return { field: 'list', why: pick(lang, 'Hier fehlen die Werte.', 'The values are missing here.') };
    const list = readList(raw);
    if (!list) return { field: 'list', why: pick(lang, 'Zahlen mit Semikolon dazwischen, zum Beispiel 4; 8; 6,5.', 'Numbers with semicolons between them, for example 4; 8; 6.5.') };
    if (list.length > 60) return { field: 'list', why: pick(lang, 'Höchstens 60 Werte.', '60 values at most.') };
    const n = frac(list.length);
    const sum = list.reduce(add, ZERO);
    const mean = div(sum, n);
    const sorted = [...list].sort((a, b) => toNumber(sub(a, b)));
    const half = Math.floor(list.length / 2);
    const median = list.length % 2 ? sorted[half]! : div(add(sorted[half - 1]!, sorted[half]!), frac(2));
    const squares = list.map((x) => mul(sub(x, mean), sub(x, mean)));
    const total = squares.reduce(add, ZERO);
    const variance = div(total, n);
    const s = rootTex(variance, lang);
    const count = new Map<string, number>();
    for (const x of sorted) count.set(text(x, lang), (count.get(text(x, lang)) ?? 0) + 1);
    const top = Math.max(...count.values());
    const T = (f: Frac) => text(f, lang);
    const short = (f: Frac) => (T(f).includes('/') ? about(toNumber(f), lang).replace('{,}', ',') : T(f));
    const steps: Step[] = [
      { say: pick(lang, 'Mittelwert: alles addieren, durch die Anzahl teilen', 'Mean: add everything, divide by how many'), tex: [`\\bar{x} = \\frac{${list.length <= 12 ? list.map((x) => texIn(x, lang)).join(' + ') : `${tex(sum, lang)}`}}{${list.length}} = \\frac{${tex(sum, lang)}}{${list.length}} = ${both(mean, lang)}`] },
      { say: list.length % 2 ? pick(lang, 'Median: der Größe nach ordnen, der mittlere Wert', 'Median: put them in order, the middle value') : pick(lang, 'Median: der Größe nach ordnen, die Mitte der beiden mittleren Werte', 'Median: put them in order, halfway between the two in the middle'), mono: [sorted.map(T).join('  '), `${pick(lang, 'Median', 'Median')} = ${short(median)}`] },
      ...(top > 1 ? [{ say: pick(lang, 'Modus: was am häufigsten vorkommt', 'Mode: what comes up most often'), mono: [[...count].filter(([, c]) => c === top).map(([v]) => v).join(', ') + ` (${top}×)`] }] : []),
      ...(list.length <= 20 ? [{ say: pick(lang, 'Abstand zum Mittelwert, dann quadrieren', 'Distance from the mean, then square it'), table: { head: ['x', 'x − x̄', '(x − x̄)²'], rows: list.map((x, i) => [T(x), short(sub(x, mean)), short(squares[i]!)]) } }] : []),
      { say: pick(lang, 'Varianz: der Mittelwert dieser Quadrate', 'Variance: the mean of these squares'), tex: [`\\sigma^2 = \\frac{${both(total, lang).split(' \\approx ')[0]}}{${list.length}} = ${both(variance, lang)}`] },
      { say: pick(lang, 'Standardabweichung: die Wurzel daraus', 'Standard deviation: the root of that'), tex: [`\\sigma = \\sqrt{${tex(variance, lang)}} ${s.exact ? '=' : '\\approx'} ${s.tex}`] }
    ];
    if (list.length > 1) steps.push({ say: pick(lang, 'Ist es nur eine Stichprobe, teilt man durch n − 1', 'If it is only a sample, divide by n − 1'), tex: [`s = \\sqrt{\\frac{${both(total, lang).split(' \\approx ')[0]}}{${list.length - 1}}} \\approx ${about(Math.sqrt(toNumber(total) / (list.length - 1)), lang)}`] });
    const row = (de: string, en: string, v: string) => `${pick(lang, de, en)}: ${v}`;
    return {
      result: [],
      words: [row('Mittelwert', 'Mean', short(mean)), row('Median', 'Median', short(median)), row('Spannweite', 'Range', `${T(sorted[0]!)} ${pick(lang, 'bis', 'to')} ${T(sorted.at(-1)!)} (${short(sub(sorted.at(-1)!, sorted[0]!))})`), row('Standardabweichung', 'Standard deviation', s.tex.replace('{,}', ',')), row('Anzahl', 'Count', String(list.length))],
      steps
    };
  }
};

/** A chance: "0,3", "30 %" or "1/6". */
function readChance(raw: string): Frac | null {
  const percent = /^(.*?)\s*%$/.exec(raw.trim());
  const f = readFrac(percent ? percent[1]! : raw);
  const p = f && percent ? div(f, frac(100)) : f;
  return p && sign(p) >= 0 && toNumber(p) <= 1 ? p : null;
}
export function choose(n: bigint, k: bigint): bigint {
  let r = 1n;
  for (let i = 1n; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

const binomial: Tool = {
  id: 'binomial',
  sign: 'nCk',
  shelf: 'maths',
  de: 'Binomialverteilung',
  en: 'Binomial distribution',
  about: { de: 'Genau, höchstens und mindestens k Treffer', en: 'Exactly, at most and at least k hits' },
  words: 'bernoulli wahrscheinlichkeit treffer stochastik erwartungswert binomialkoeffizient probability chance expected value',
  fields: [num('n', '10', 'Versuche n', 'Tries n'), { id: 'p', label: { de: 'Trefferchance p', en: 'Chance p' }, start: '1/6', kind: 'text', mode: 'decimal', keys: ['/', '%'] }, num('k', '2', 'Treffer k', 'Hits k')],
  rows: [[{ tex: 'n =' }, 'n', { tex: 'k =' }, 'k'], ['p']],
  solve(values, lang): Answer {
    const whole = (id: string, min: number, max: number): number | Wrong => {
      const s = (values[id] ?? '').trim();
      return /^\d{1,4}$/.test(s) && Number(s) >= min && Number(s) <= max ? Number(s) : { field: id, why: pick(lang, `Eine ganze Zahl von ${min} bis ${max}.`, `A whole number from ${min} to ${max}.`) };
    };
    const n = whole('n', 1, 1000);
    if (typeof n !== 'number') return n;
    const k = whole('k', 0, n);
    if (typeof k !== 'number') return k;
    const p = readChance(values.p ?? '');
    if (!p) return { field: 'p', why: pick(lang, 'Eine Zahl von 0 bis 1, zum Beispiel 0,3 oder 30 % oder 1/6.', 'A number from 0 to 1, for example 0.3 or 30 % or 1/6.') };
    const P = toNumber(p);
    const logs = (i: number) => {
      let s = 0;
      for (let j = 1; j <= i; j++) s += Math.log((n - i + j) / j);
      return s;
    };
    const one = (i: number) => (P === 0 ? Number(i === 0) : P === 1 ? Number(i === n) : Math.exp(logs(i) + i * Math.log(P) + (n - i) * Math.log1p(-P)));
    const sumTo = (from: number, to: number) => {
      let s = 0;
      for (let i = from; i <= to; i++) s += one(i);
      return Math.min(1, s);
    };
    const [exact, most, least] = [one(k), sumTo(0, k), sumTo(k, n)];
    const q = sub(ONE, p);
    const percent = (v: number) => `${about(v, lang, 4)} = ${about(v * 100, lang, 2)}\\,\\%`;
    const paren = (f: Frac) => (tex(f, lang).includes('frac') ? `\\left(${tex(f, lang)}\\right)` : tex(f, lang));
    const c = choose(BigInt(n), BigInt(k));
    const sd = Math.sqrt(n * P * (1 - P));
    return {
      result: [`P(X = ${k}) \\approx ${percent(exact)}`, `P(X \\le ${k}) \\approx ${percent(most)}`, `P(X \\ge ${k}) \\approx ${percent(least)}`],
      steps: [
        { say: pick(lang, `Wie viele Wege gibt es, ${k} Treffer auf ${n} Versuche zu verteilen?`, `How many ways are there to place ${k} hits in ${n} tries?`), tex: [`\\binom{${n}}{${k}} = ${c < 10n ** 15n ? c : `\\text{${c.toString().length} ${pick(lang, 'Stellen', 'digits')}}`}`] },
        { say: pick(lang, 'Jeder Weg hat dieselbe Chance: Treffer hoch k mal Nieten hoch n − k', 'Every way has the same chance: hit to the k times miss to the n − k'), tex: [`P(X = ${k}) = \\binom{${n}}{${k}} \\cdot ${paren(p)}^{${k}} \\cdot ${paren(q)}^{${n - k}} \\approx ${percent(exact)}`] },
        { say: pick(lang, `Höchstens ${k}: alle von 0 bis ${k} addieren`, `At most ${k}: add all from 0 to ${k}`), tex: [`P(X \\le ${k}) = \\sum_{i=0}^{${k}} P(X = i) \\approx ${percent(most)}`] },
        { say: k === 0 ? pick(lang, 'Mindestens 0 ist sicher', 'At least 0 is certain') : pick(lang, `Mindestens ${k}: das Gegenteil von höchstens ${k - 1}`, `At least ${k}: the opposite of at most ${k - 1}`), tex: [k === 0 ? 'P(X \\ge 0) = 1' : `P(X \\ge ${k}) = 1 - P(X \\le ${k - 1}) \\approx ${percent(least)}`] },
        { say: pick(lang, 'Erwartungswert und Standardabweichung', 'Expected value and standard deviation'), tex: [`\\mu = n \\cdot p = ${both(mul(frac(n), p), lang)}`, `\\sigma = \\sqrt{n \\cdot p \\cdot (1 - p)} \\approx ${about(sd, lang)}`] }
      ]
    };
  }
};

const vectors: Tool = {
  id: 'vectors',
  sign: 'a⃗',
  shelf: 'maths',
  de: 'Vektoren',
  en: 'Vectors',
  about: { de: 'Länge, Skalarprodukt, Winkel und Kreuzprodukt', en: 'Length, dot product, angle and cross product' },
  words: 'betrag skalarprodukt winkel zwischen vektoren kreuzprodukt vektorprodukt orthogonal parallel dot cross length angle',
  fields: [num('a1', '2'), num('a2', '1'), num('a3', '2'), num('b1', '1'), num('b2', '-2'), num('b3', '2')],
  rows: [
    [{ tex: '\\vec{a} = (' }, 'a1', { tex: '\\mid' }, 'a2', { tex: '\\mid' }, 'a3', { tex: ')' }],
    [{ tex: '\\vec{b} = (' }, 'b1', { tex: '\\mid' }, 'b2', { tex: '\\mid' }, 'b3', { tex: ')' }]
  ],
  solve(values, lang): Answer {
    const got = readAll(values, ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'], lang);
    if (isWrong(got)) return got;
    const [a, b] = [[got.a1, got.a2, got.a3], [got.b1, got.b2, got.b3]];
    if (a.every(isZero)) return { field: 'a1', why: pick(lang, 'Der Nullvektor hat keine Richtung.', 'The zero vector has no direction.') };
    if (b.every(isZero)) return { field: 'b1', why: pick(lang, 'Der Nullvektor hat keine Richtung.', 'The zero vector has no direction.') };
    const col = (v: Frac[]) => `\\begin{pmatrix} ${v.map((x) => tex(x, lang)).join(' \\\\ ')} \\end{pmatrix}`;
    const square = (v: Frac[]) => v.reduce((s, x) => add(s, mul(x, x)), ZERO);
    const dot = a.reduce((s, x, i) => add(s, mul(x, b[i]!)), ZERO);
    const cross = [0, 1, 2].map((i) => sub(mul(a[(i + 1) % 3]!, b[(i + 2) % 3]!), mul(a[(i + 2) % 3]!, b[(i + 1) % 3]!)));
    const len = (name: string, v: Frac[]) => {
      const s = square(v);
      const r = rootTex(s, lang);
      return `|\\vec{${name}}| = \\sqrt{${v.map((x) => `${texIn(x, lang)}^2`).join(' + ')}} = \\sqrt{${tex(s, lang)}}${r.exact ? ` = ${r.tex}` : ` \\approx ${r.tex}`}`;
    };
    const [la, lb] = [Math.sqrt(toNumber(square(a))), Math.sqrt(toNumber(square(b)))];
    const cos = Math.max(-1, Math.min(1, toNumber(dot) / (la * lb)));
    const flat = cross.every(isZero);
    const angle = flat ? (sign(dot) > 0 ? 0 : 180) : (Math.acos(cos) * 180) / Math.PI;
    const steps: Step[] = [
      { say: pick(lang, 'Länge: Wurzel aus der Summe der Quadrate', 'Length: root of the sum of the squares'), tex: [len('a', a), len('b', b)] },
      { say: pick(lang, 'Skalarprodukt: gleiche Zeilen malnehmen und addieren', 'Dot product: multiply equal rows and add up'), tex: [`\\vec{a} \\cdot \\vec{b} = ${a.map((x, i) => `${i ? texIn(x, lang) : tex(x, lang)} \\cdot ${texIn(b[i]!, lang)}`).join(' + ')} = ${tex(dot, lang)}`] },
      { say: isZero(dot) ? pick(lang, 'Das Skalarprodukt ist 0: Die Vektoren stehen senkrecht aufeinander.', 'The dot product is 0: the vectors are at a right angle.') : pick(lang, 'Winkel dazwischen', 'Angle between them'), tex: isZero(dot) ? ['\\alpha = 90^\\circ'] : [`\\cos \\alpha = \\frac{\\vec{a} \\cdot \\vec{b}}{|\\vec{a}| \\cdot |\\vec{b}|} \\approx ${about(cos, lang, 4)}`, `\\alpha \\approx ${about(angle, lang, 2)}^\\circ`] },
      { say: pick(lang, 'Kreuzprodukt: steht senkrecht auf beiden', 'Cross product: at a right angle to both'), tex: [`\\vec{a} \\times \\vec{b} = \\begin{pmatrix} a_2 b_3 - a_3 b_2 \\\\ a_3 b_1 - a_1 b_3 \\\\ a_1 b_2 - a_2 b_1 \\end{pmatrix} = ${col(cross)}`] },
      flat ? { say: pick(lang, 'Das Kreuzprodukt ist der Nullvektor: Die Vektoren sind parallel.', 'The cross product is the zero vector: the vectors are parallel.') } : { say: pick(lang, 'Seine Länge ist die Fläche des Parallelogramms aus beiden', 'Its length is the area of the parallelogram of both'), tex: [`A \\approx ${about(Math.sqrt(toNumber(square(cross))), lang)}`] }
    ];
    return { result: [`\\vec{a} \\cdot \\vec{b} = ${tex(dot, lang)}`, `\\alpha ${isZero(dot) || flat ? '=' : '\\approx'} ${about(isZero(dot) ? 90 : angle, lang, 2)}^\\circ`, `\\vec{a} \\times \\vec{b} = ${col(cross)}`], steps };
  }
};

// ---------- triangles ----------

type Corner = 'a' | 'b' | 'c';
const CORNERS: Corner[] = ['a', 'b', 'c'];
const GREEK: Record<Corner, string> = { a: '\\alpha', b: '\\beta', c: '\\gamma' };
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

const triangle: Tool = {
  id: 'triangle',
  sign: '△',
  shelf: 'maths',
  de: 'Dreieck berechnen',
  en: 'Solve a triangle',
  about: { de: 'Drei Angaben, den Rest mit Sinus- und Kosinussatz', en: 'Three values given, the rest with the sine and cosine rules' },
  words: 'sinussatz kosinussatz pythagoras trigonometrie seite winkel fläche sine cosine rule law angle side',
  fields: [
    ...CORNERS.map((c, i) => ({ id: c, label: { de: `Seite ${c}`, en: `Side ${c}` }, start: ['5', '7', ''][i]!, kind: 'number' as const, optional: true })),
    ...CORNERS.map((c, i) => ({ id: `${c}w`, label: { de: `Winkel ${'αβγ'[i]} (°)`, en: `Angle ${'αβγ'[i]} (°)` }, start: ['', '', '60'][i]!, kind: 'number' as const, optional: true }))
  ],
  rows: [['a', 'b', 'c'], ['aw', 'bw', 'cw']],
  solve(values, lang): Answer {
    const S: Partial<Record<Corner, number>> = {};
    const W: Partial<Record<Corner, number>> = {};
    for (const c of CORNERS) for (const [box, id] of [[S, c], [W, `${c}w`]] as const) {
      const raw = (values[id] ?? '').trim();
      if (!raw) continue;
      const v = readFrac(raw);
      if (!v || sign(v) <= 0) return { field: id, why: pick(lang, 'Hier passt nur eine Zahl über 0.', 'Only a number above 0 fits here.') };
      box[c] = toNumber(v);
    }
    const [sides, angles] = [CORNERS.filter((c) => S[c] !== undefined), CORNERS.filter((c) => W[c] !== undefined)];
    const steps: Step[] = [];
    const n = (v: number, places = 3) => about(v, lang, places);
    const given = { side: new Set(sides), angle: new Set(angles) };
    const first = CORNERS.find((c) => S[c] === undefined);
    if (sides.length + angles.length !== 3 || sides.length === 0) return { field: first ?? 'aw', why: sides.length === 0 && angles.length > 0 ? pick(lang, 'Mindestens eine Seite muss bekannt sein.', 'At least one side has to be known.') : pick(lang, `Genau drei Angaben, die anderen Felder leer. Jetzt sind es ${sides.length + angles.length}.`, `Exactly three values, the other fields empty. Now there are ${sides.length + angles.length}.`) };
    if (angles.reduce((s, c) => s + W[c]!, 0) >= 180) return { field: `${angles.at(-1)!}w`, why: pick(lang, 'Alle Winkel zusammen sind 180°. Das ist schon zu viel.', 'All angles together are 180°. This is too much already.') };
    const lastAngle = (w: Partial<Record<Corner, number>>) => {
      const m = CORNERS.find((c) => w[c] === undefined)!;
      const [p, q] = CORNERS.filter((c) => c !== m);
      w[m] = 180 - w[p!]! - w[q!]!;
      return `${GREEK[m]} = 180^\\circ - ${n(w[p!]!, 2)}^\\circ - ${n(w[q!]!, 2)}^\\circ = ${n(w[m]!, 2)}^\\circ`;
    };
    const cosAngle = (c: Corner) => {
      const [p, q] = CORNERS.filter((x) => x !== c) as [Corner, Corner];
      W[c] = deg(Math.acos((S[p]! ** 2 + S[q]! ** 2 - S[c]! ** 2) / (2 * S[p]! * S[q]!)));
      return [`\\cos ${GREEK[c]} = \\frac{${p}^2 + ${q}^2 - ${c}^2}{2 \\cdot ${p} \\cdot ${q}} = \\frac{${n(S[p]!)}^2 + ${n(S[q]!)}^2 - ${n(S[c]!)}^2}{2 \\cdot ${n(S[p]!)} \\cdot ${n(S[q]!)}}`, `${GREEK[c]} \\approx ${n(W[c]!, 2)}^\\circ`];
    };
    const sum = pick(lang, 'Winkelsumme: alle drei sind 180°', 'Angle sum: all three are 180°');
    const cosine = pick(lang, 'Kosinussatz', 'Cosine rule');
    const sine = pick(lang, 'Sinussatz', 'Sine rule');
    let second: { side: Partial<Record<Corner, number>>; angle: Partial<Record<Corner, number>> } | null = null;

    if (sides.length === 3) {
      const long = [...CORNERS].sort((x, y) => S[y]! - S[x]!)[0]!;
      const rest = CORNERS.filter((c) => c !== long);
      if (S[long]! >= S[rest[0]!]! + S[rest[1]!]!) return { field: long, why: pick(lang, 'So lange Seiten schließen sich nicht: Die längste muss kürzer sein als die beiden anderen zusammen.', 'These sides do not close: the longest has to be shorter than the other two together.') };
      steps.push({ say: pick(lang, `${cosine}, mit der längsten Seite beginnen`, `${cosine}, starting with the longest side`), tex: cosAngle(long) }, { say: `${cosine}`, tex: cosAngle(rest[0]!) });
      steps.push({ say: sum, tex: [lastAngle(W)] });
    } else if (sides.length === 2 && S[angles[0]!] === undefined) {
      const c = angles[0]!;
      const [p, q] = sides as [Corner, Corner];
      S[c] = Math.sqrt(S[p]! ** 2 + S[q]! ** 2 - 2 * S[p]! * S[q]! * Math.cos(rad(W[c]!)));
      steps.push({ say: pick(lang, 'Zwei Seiten und der Winkel dazwischen: Kosinussatz', 'Two sides and the angle between them: cosine rule'), tex: [`${c}^2 = ${p}^2 + ${q}^2 - 2 \\cdot ${p} \\cdot ${q} \\cdot \\cos ${GREEK[c]}`, `${c} = \\sqrt{${n(S[p]!)}^2 + ${n(S[q]!)}^2 - 2 \\cdot ${n(S[p]!)} \\cdot ${n(S[q]!)} \\cdot \\cos ${n(W[c]!, 2)}^\\circ} \\approx ${n(S[c]!)}`] });
      steps.push({ say: cosine, tex: cosAngle(p) }, { say: sum, tex: [lastAngle(W)] });
    } else if (sides.length === 2) {
      // Two sides and an angle that is not between them: one, two or no triangles.
      const c = angles[0]!;
      const p = sides.find((x) => x !== c)!;
      const s = (S[p]! * Math.sin(rad(W[c]!))) / S[c]!;
      // Values measured or rounded to a few digits may miss the right angle by a hair.
      if (s > 1.0005) return { field: c, why: pick(lang, `Seite ${c} ist zu kurz, sie reicht nicht bis zur anderen.`, `Side ${c} is too short, it does not reach the other one.`) };
      const w1 = deg(Math.asin(Math.min(1, s)));
      if (w1 + W[c]! >= 180) return { field: c, why: pick(lang, 'Mit diesen Werten gibt es kein Dreieck.', 'There is no triangle with these values.') };
      steps.push({ say: sine, tex: [`\\frac{\\sin ${GREEK[p]}}{${p}} = \\frac{\\sin ${GREEK[c]}}{${c}}`, `\\sin ${GREEK[p]} = \\frac{${n(S[p]!)} \\cdot \\sin ${n(W[c]!, 2)}^\\circ}{${n(S[c]!)}} \\approx ${n(s, 4)}`, `${GREEK[p]} \\approx ${n(w1, 2)}^\\circ`] });
      if (180 - w1 + W[c]! < 180 - 1e-9 && Math.abs(w1 - 90) > 1e-6) {
        const w = { [c]: W[c]!, [p]: 180 - w1 } as Partial<Record<Corner, number>>;
        const m = CORNERS.find((x) => x !== c && x !== p)!;
        w[m] = 180 - W[c]! - (180 - w1);
        second = { side: { ...S, [m]: (S[c]! * Math.sin(rad(w[m]!))) / Math.sin(rad(W[c]!)) }, angle: w };
      }
      W[p] = w1;
      steps.push({ say: sum, tex: [lastAngle(W)] });
      const m = CORNERS.find((x) => S[x] === undefined)!;
      S[m] = (S[c]! * Math.sin(rad(W[m]!))) / Math.sin(rad(W[c]!));
      steps.push({ say: sine, tex: [`${m} = \\frac{${c} \\cdot \\sin ${GREEK[m]}}{\\sin ${GREEK[c]}} \\approx ${n(S[m]!)}`] });
      if (second) steps.push({ say: pick(lang, `Es gibt ein zweites Dreieck: Zu demselben Sinus passt auch 180° − ${n(w1, 2).replace('{,}', ',')}°`, `There is a second triangle: 180° − ${n(w1, 2)}° has the same sine`), tex: [CORNERS.map((x) => `${GREEK[x]} \\approx ${n(second!.angle[x]!, 2)}^\\circ`).join(' \\quad '), `${m} \\approx ${n(second.side[m]!)}`] });
    } else {
      const c = sides[0]!;
      steps.push({ say: sum, tex: [lastAngle(W)] });
      for (const x of CORNERS.filter((y) => y !== c)) {
        S[x] = (S[c]! * Math.sin(rad(W[x]!))) / Math.sin(rad(W[c]!));
        steps.push({ say: sine, tex: [`${x} = \\frac{${c} \\cdot \\sin ${GREEK[x]}}{\\sin ${GREEK[c]}} = \\frac{${n(S[c]!)} \\cdot \\sin ${n(W[x]!, 2)}^\\circ}{\\sin ${n(W[c]!, 2)}^\\circ} \\approx ${n(S[x]!)}`] });
      }
    }
    const area = 0.5 * S.a! * S.b! * Math.sin(rad(W.c!));
    steps.push({ say: pick(lang, 'Fläche und Umfang', 'Area and perimeter'), tex: [`A = \\tfrac{1}{2} \\cdot a \\cdot b \\cdot \\sin \\gamma \\approx ${n(area)}`, `U = a + b + c \\approx ${n(S.a! + S.b! + S.c!)}`] });
    return { result: [CORNERS.map((c) => `${c} ${given.side.has(c) ? '=' : '\\approx'} ${n(S[c]!)}`).join(' \\quad '), CORNERS.map((c) => `${GREEK[c]} ${given.angle.has(c) ? '=' : '\\approx'} ${n(W[c]!, 2)}^\\circ`).join(' \\quad '), `A \\approx ${n(area)}`], ...(second ? { words: [pick(lang, 'Es gibt noch ein zweites Dreieck, siehe unten.', 'There is a second triangle, see below.')] } : {}), steps };
  }
};

const growth: Tool = {
  id: 'growth',
  sign: 'bˣ',
  shelf: 'maths',
  de: 'Wachstum und Zerfall',
  en: 'Growth and decay',
  about: { de: 'Exponentialfunktion durch zwei Punkte, mit Verdopplungszeit', en: 'Exponential function through two points, with the doubling time' },
  words: 'exponentialfunktion halbwertszeit verdopplungszeit wachstumsfaktor zerfall logarithmus half life doubling factor exponential',
  fields: [num('x1', '0'), num('y1', '200'), num('x2', '3'), num('y2', '1600')],
  rows: [
    [{ tex: 'P_1(' }, 'x1', { tex: '\\mid' }, 'y1', { tex: ')' }],
    [{ tex: 'P_2(' }, 'x2', { tex: '\\mid' }, 'y2', { tex: ')' }]
  ],
  solve(values, lang): Answer {
    const got = readAll(values, ['x1', 'y1', 'x2', 'y2'], lang);
    if (isWrong(got)) return got;
    const { x1, y1, x2, y2 } = got;
    if (isZero(sub(x2, x1))) return { field: 'x2', why: pick(lang, 'Die beiden Stellen müssen verschieden sein.', 'The two places have to be different.') };
    for (const [id, y] of [['y1', y1], ['y2', y2]] as const) if (sign(y) <= 0) return { field: id, why: pick(lang, 'Eine Exponentialfunktion a · bˣ mit a über 0 hat nur Werte über 0.', 'An exponential function a · bˣ with a above 0 only has values above 0.') };
    const ratio = div(y2, y1);
    const dx = sub(x2, x1);
    if (isOne(ratio)) return { field: 'y2', why: pick(lang, 'Beide Werte sind gleich, da wächst nichts.', 'Both values are the same, nothing grows here.') };
    const b = toNumber(ratio) ** (1 / toNumber(dx));
    const a = toNumber(y1) / b ** toNumber(x1);
    const n = (v: number, p = 4) => about(v, lang, p);
    const eq = `f(x) = ${n(a)} \\cdot ${n(b)}^{x}`;
    const rate = (b - 1) * 100;
    const time = Math.log(b > 1 ? 2 : 0.5) / Math.log(b);
    const near = (v: number, w: number) => (Math.abs(v - Number(v.toFixed(4))) < 1e-9 * Math.max(1, w) ? '=' : '\\approx');
    const p1: [number, number] = [toNumber(x1), toNumber(y1)];
    const p2: [number, number] = [toNumber(x2), toNumber(y2)];
    return {
      result: [eq, `${rate > 0 ? '+' : '-'}${n(Math.abs(rate), 2)}\\,\\% \\text{ ${pick(lang, 'je Schritt', 'per step')}}`],
      steps: [
        { say: pick(lang, 'Beide Punkte in f(x) = a · bˣ einsetzen und durcheinander teilen, dann fällt a weg', 'Put both points into f(x) = a · bˣ and divide them, then a drops out'), tex: [`b^{${tex(dx, lang)}} = \\frac{${tex(y2, lang)}}{${tex(y1, lang)}} = ${both(ratio, lang)}`] },
        { say: pick(lang, 'Wurzel ziehen', 'Take the root'), tex: [`b = \\left(${tex(ratio, lang)}\\right)^{\\frac{1}{${tex(dx, lang)}}} ${near(b, b)} ${n(b)}`] },
        { say: pick(lang, 'Mit einem Punkt nach a auflösen', 'Solve for a with one point'), tex: [`a = \\frac{${tex(y1, lang)}}{b^{${tex(x1, lang)}}} ${near(a, a)} ${n(a)}`] },
        { say: b > 1 ? pick(lang, 'Wachstum je Schritt: b − 1', 'Growth per step: b − 1') : pick(lang, 'Abnahme je Schritt: 1 − b', 'Loss per step: 1 − b'), tex: [`${n(Math.abs(rate) / 100)} = ${n(Math.abs(rate), 2)}\\,\\%`] },
        { say: b > 1 ? pick(lang, 'Verdopplungszeit', 'Doubling time') : pick(lang, 'Halbwertszeit', 'Half-life'), tex: [`x = \\frac{\\ln ${b > 1 ? '2' : pick(lang, '0{,}5', '0.5')}}{\\ln ${n(b)}} \\approx ${n(time, 3)}`] }
      ],
      graph: { functions: [{ expr: `${a}*${b}^x`.replace(/e([+-]?\d+)/g, '*10^($1)'), label: 'f' }], points: [p1, p2], ...windowFor([p1, p2]) }
    };
  }
};

export const MORE_MATHS: Tool[] = [integral, tangent, triangle, vectors, growth, stats, binomial];
