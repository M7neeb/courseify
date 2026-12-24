// Maths tools: exact fractions and roots all the way, rounded only at the end and then marked as such.

import { about, add, div, frac, gcd, isOne, isZero, mul, neg, ONE, readFrac, root, sign, sub, tex, texIn, toNumber, ZERO, type Frac, type Lang } from './fraction.ts';
import { pick, windowFor, type Answer, type Field, type Step, type Tool, type Wrong } from './way.ts';

export const num = (id: string, start: string, de = id, en = id): Field => ({ id, label: { de, en }, start, kind: 'number' });
const TWO = frac(2);

/** All number fields read, or the first one that cannot be. Empty counts as 0 only where that is said. */
export function readAll<K extends string>(values: Record<string, string>, ids: readonly K[], lang: Lang): Record<K, Frac> | Wrong {
  const out = {} as Record<K, Frac>;
  for (const id of ids) {
    const f = readFrac(values[id] ?? '');
    if (!f) return { field: id, why: (values[id] ?? '').trim() === '' ? pick(lang, 'Hier fehlt eine Zahl.', 'A number is missing here.') : pick(lang, 'Das ist keine Zahl.', "That isn't a number.") };
    out[id] = f;
  }
  return out;
}
export const isWrong = (x: object): x is Wrong => 'why' in x;

/** "2x^2 - 3x + 1" from the numbers in front, the highest power first. */
export function poly(coefs: readonly Frac[], lang: Lang, v = 'x'): string {
  let out = '';
  coefs.forEach((c, i) => {
    if (isZero(c)) return;
    const power = coefs.length - 1 - i;
    const x = power === 0 ? '' : power === 1 ? v : `${v}^{${power}}`;
    const size = c.n < 0n ? neg(c) : c;
    const front = x && isOne(size) ? '' : tex(size, lang);
    out += (out ? (c.n < 0n ? ' - ' : ' + ') : c.n < 0n ? '-' : '') + front + x;
  });
  return out || '0';
}
/** The same for the parser that draws. */
export const drawn = (coefs: readonly Frac[]): string => coefs.map((c, i) => `(${c.n})/(${c.d})*x^${coefs.length - 1 - i}`).join('+');
export const at = (coefs: readonly Frac[], x: Frac): Frac => coefs.reduce((s, c) => add(mul(s, x), c), ZERO);
export const atNum = (coefs: readonly Frac[], x: number): number => coefs.reduce((s, c) => s * x + toNumber(c), 0);
export const slope = (coefs: readonly Frac[]): Frac[] => coefs.slice(0, -1).map((c, i) => mul(c, frac(coefs.length - 1 - i)));

export interface Root {
  v: number;
  /** Only when it is a fraction. */
  f?: Frac;
  tex: string;
}
const known = (f: Frac, lang: Lang): Root => ({ v: toNumber(f), f, tex: tex(f, lang) });

const surd = (factor: Frac, r: bigint): string => {
  const [n, d] = [factor.n === 1n ? '' : `${factor.n}`, factor.d];
  return d === 1n ? `${n}\\sqrt{${r}}` : `\\frac{${n}\\sqrt{${r}}}{${d}}`;
};

/** x² + px + q = 0, with every line of the way. */
export function pq(p: Frac, q: Frac, lang: Lang, v = 'x'): { roots: Root[]; steps: Step[] } {
  const half = div(p, TWO);
  const D = sub(mul(half, half), q);
  const minus = neg(half);
  const steps: Step[] = [
    {
      say: pick(lang, 'p und q in die pq-Formel einsetzen', 'Put p and q into the formula'),
      tex: [
        `p = ${tex(p, lang)} \\qquad q = ${tex(q, lang)}`,
        `${v}_{1,2} = -\\frac{p}{2} \\pm \\sqrt{\\left(\\frac{p}{2}\\right)^2 - q}`,
        `${v}_{1,2} = -\\frac{${tex(p, lang)}}{2} \\pm \\sqrt{\\left(\\frac{${tex(p, lang)}}{2}\\right)^2 - ${texIn(q, lang)}}`
      ]
    },
    { say: pick(lang, 'Unter der Wurzel ausrechnen', 'Work out what is under the root'), tex: [`${v}_{1,2} = ${isZero(minus) ? '' : `${tex(minus, lang)} `}\\pm \\sqrt{${tex(D, lang)}}`] }
  ];
  if (sign(D) < 0) {
    steps.push({ say: pick(lang, 'Unter der Wurzel steht eine negative Zahl. Es gibt keine reelle Lösung.', 'There is a negative number under the root. There is no real solution.') });
    return { roots: [], steps };
  }
  if (isZero(D)) {
    steps.push({ say: pick(lang, 'Unter der Wurzel steht 0. Es gibt genau eine Lösung.', 'There is 0 under the root. There is exactly one solution.'), tex: [`${v} = ${tex(minus, lang)}`] });
    return { roots: [known(minus, lang)], steps };
  }
  const { factor, r } = root(D);
  if (r === 1n) {
    const roots = [sub(minus, factor), add(minus, factor)].map((f) => known(f, lang));
    steps.push({
      say: pick(lang, 'Beide Lösungen ausrechnen', 'Work out both solutions'),
      tex: roots.map((x, i) => `${v}_${i + 1} = ${isZero(minus) ? '' : `${tex(minus, lang)} `}${i ? (isZero(minus) ? '' : '+ ') : '- '}${tex(factor, lang)} = ${x.tex}`)
    });
    return { roots, steps };
  }
  const w = toNumber(factor) * Math.sqrt(Number(r));
  const roots = [-1, 1].map((s): Root => ({ v: toNumber(minus) + s * w, tex: `${isZero(minus) ? '' : `${tex(minus, lang)} `}${s < 0 ? '- ' : isZero(minus) ? '' : '+ '}${surd(factor, r)}` }));
  steps.push({ say: pick(lang, 'Die Wurzel geht nicht auf. Genau und gerundet:', 'The root is not a whole number. Exact and rounded:'), tex: roots.map((x, i) => `${v}_${i + 1} = ${x.tex} \\approx ${about(x.v, lang)}`) });
  return { roots, steps };
}

const shown = (r: Root, lang: Lang) => (r.f ? r.tex : `${r.tex} \\approx ${about(r.v, lang)}`);
const short = (r: Root, lang: Lang) => (r.f ? r.tex : about(r.v, lang));

/** ax² + bx + c = 0 as far down as it goes. */
function quadratic(a: Frac, b: Frac, c: Frac, lang: Lang, v = 'x'): { roots: Root[]; steps: Step[]; all?: boolean } {
  if (isZero(a)) {
    if (isZero(b)) return { roots: [], all: isZero(c), steps: [{ say: isZero(c) ? pick(lang, 'Das stimmt für jedes x.', 'That is true for every x.') : pick(lang, 'Das stimmt für kein x.', 'That is true for no x.'), tex: [`${tex(c, lang)} = 0`] }] };
    const x = div(neg(c), b);
    return { roots: [known(x, lang)], steps: [{ say: pick(lang, 'Kein x², also einfach nach x auflösen', 'No x², so just solve for x'), tex: [`${poly([b, ZERO], lang, v)} = ${tex(neg(c), lang)}`, `${v} = ${tex(x, lang)}`] }] };
  }
  const steps: Step[] = [];
  const [p, q] = [div(b, a), div(c, a)];
  if (!isOne(a)) steps.push({ say: pick(lang, `Durch ${plain(a, lang)} teilen, damit vor x² nichts mehr steht`, `Divide by ${plain(a, lang)}, so that nothing stands before x²`), tex: [`${poly([ONE, p, q], lang, v)} = 0`] });
  if (isZero(b)) {
    const r = neg(q);
    steps.push({ say: pick(lang, 'Kein x, also nach x² auflösen', 'No x, so solve for x²'), tex: [`${v}^2 = ${tex(r, lang)}`] });
    if (sign(r) < 0) return { roots: [], steps: [...steps, { say: pick(lang, 'Ein Quadrat ist nie negativ. Es gibt keine reelle Lösung.', 'A square is never negative. There is no real solution.') }] };
    if (isZero(r)) return { roots: [known(ZERO, lang)], steps: [...steps, { say: pick(lang, 'Genau eine Lösung', 'Exactly one solution'), tex: [`${v} = 0`] }] };
    const { factor, r: rest } = root(r);
    const roots = rest === 1n ? [neg(factor), factor].map((f) => known(f, lang)) : [-1, 1].map((s): Root => ({ v: s * toNumber(factor) * Math.sqrt(Number(rest)), tex: `${s < 0 ? '-' : ''}${surd(factor, rest)}` }));
    return { roots, steps: [...steps, { say: pick(lang, 'Wurzel ziehen, mit Plus und Minus', 'Take the root, with plus and minus'), tex: roots.map((x, i) => `${v}_${i + 1} = ${shown(x, lang)}`) }] };
  }
  if (isZero(c)) {
    const x = neg(p);
    const roots = [ZERO, x].sort((m, n) => toNumber(m) - toNumber(n)).map((f) => known(f, lang));
    return { roots, steps: [...steps, { say: pick(lang, 'Keine Zahl ohne x, also x ausklammern', 'No number without x, so take out x'), tex: [`${v} \\cdot (${poly([ONE, p], lang, v)}) = 0`] }, { say: pick(lang, 'Ein Produkt ist 0, wenn ein Faktor 0 ist', 'A product is 0 when one factor is 0'), tex: roots.map((r, i) => `${v}_${i + 1} = ${r.tex}`) }] };
  }
  const way = pq(p, q, lang, v);
  return { roots: way.roots, steps: [...steps, ...way.steps] };
}
const plain = (a: Frac, lang: Lang) => (a.d === 1n ? `${a.n}` : about(toNumber(a), lang).replace('{,}', ','));

export const point = (x: string, y: string) => `(${x} \\mid ${y})`;

const quad: Tool = {
  id: 'pq',
  sign: 'x²',
  shelf: 'maths',
  de: 'Quadratische Gleichung',
  en: 'Quadratic equation',
  about: { de: 'pq-Formel mit allen Schritten', en: 'The quadratic formula with every step' },
  words: 'pq formel mitternachtsformel abc nullstellen lösen quadratic formula roots solve parabel',
  fields: [num('a', '1'), num('b', '-6'), num('c', '5')],
  rows: [['a', { tex: 'x^2\\,+' }, 'b', { tex: 'x\\,+' }, 'c', { tex: '= 0' }]],
  solve(values, lang): Answer {
    const got = readAll(values, ['a', 'b', 'c'], lang);
    if (isWrong(got)) return got;
    const { a, b, c } = got;
    const way = quadratic(a, b, c, lang);
    const steps: Step[] = [{ say: pick(lang, 'Gleichung', 'Equation'), tex: [`${poly([a, b, c], lang)} = 0`] }, ...way.steps];
    const none = way.all ? pick(lang, 'Jede Zahl ist eine Lösung.', 'Every number is a solution.') : pick(lang, 'Keine reelle Lösung', 'No real solution');
    if (way.roots.length === 2 && way.roots.every((r) => r.f)) {
      const [x, y] = way.roots.map((r) => r.f!);
      steps.push({ say: pick(lang, 'Probe mit dem Satz von Vieta', 'Check with Vieta'), tex: [`x_1 + x_2 = ${tex(x!, lang)} + ${texIn(y!, lang)} = ${tex(add(x!, y!), lang)} = -p`, `x_1 \\cdot x_2 = ${tex(x!, lang)} \\cdot ${texIn(y!, lang)} = ${tex(mul(x!, y!), lang)} = q`] });
    }
    if (!isZero(a) && way.roots.length > 0 && way.roots.every((r) => r.f)) {
      const factor = (r: Root) => (isZero(r.f!) ? 'x' : `(${poly([ONE, neg(r.f!)], lang)})`);
      const front = isOne(a) ? '' : isOne(neg(a)) ? '-' : `${tex(a, lang)} \\cdot `;
      steps.push({ say: pick(lang, 'In Faktoren geschrieben', 'Written as factors'), tex: [`${front}${way.roots.length === 1 ? `${factor(way.roots[0]!)}^2` : way.roots.map(factor).join(' \\cdot ')} = 0`] });
    }
    const points = way.roots.map((r): [number, number] => [r.v, 0]);
    const top: [number, number][] = isZero(a) ? [] : [[-toNumber(b) / (2 * toNumber(a)), atNum([a, b, c], -toNumber(b) / (2 * toNumber(a)))]];
    return {
      result: way.roots.map((r, i) => `x${way.roots.length > 1 ? `_${i + 1}` : ''} = ${shown(r, lang)}`),
      ...(way.roots.length === 0 ? { words: [none] } : {}),
      steps,
      ...(isZero(a) && isZero(b) ? {} : { graph: { functions: [{ expr: drawn([a, b, c]), label: 'f' }], points, ...windowFor([...points, ...top, [0, toNumber(c)]]) } })
    };
  }
};

const parabola: Tool = {
  id: 'vertex',
  sign: 'S',
  shelf: 'maths',
  de: 'Scheitelpunkt einer Parabel',
  en: 'Vertex of a parabola',
  about: { de: 'Von der Normalform zur Scheitelpunktform', en: 'From the standard form to the vertex form' },
  words: 'scheitelpunktform quadratische ergänzung normalform vertex form completing the square extremum maximum minimum',
  fields: [num('a', '2'), num('b', '-8'), num('c', '3')],
  rows: [[{ tex: 'f(x) =' }, 'a', { tex: 'x^2\\,+' }, 'b', { tex: 'x\\,+' }, 'c']],
  solve(values, lang): Answer {
    const got = readAll(values, ['a', 'b', 'c'], lang);
    if (isWrong(got)) return got;
    const { a, b, c } = got;
    if (isZero(a)) return { field: 'a', why: pick(lang, 'Mit 0 vor x² ist es keine Parabel.', 'With 0 before x² it is no parabola.') };
    const p = div(b, a);
    const half = div(p, TWO);
    const sq = mul(half, half);
    const [d, e] = [neg(half), sub(c, mul(a, sq))];
    const front = isOne(a) ? '' : isOne(neg(a)) ? '-' : `${tex(a, lang)} \\cdot `;
    const inner = (extra: string) => (front ? `${front}\\left[${extra}\\right]` : extra);
    const bracket = isZero(half) ? 'x^2' : `(${poly([ONE, half], lang)})^2`;
    const tail = isZero(e) ? '' : ` ${sign(e) < 0 ? '-' : '+'} ${tex(sign(e) < 0 ? neg(e) : e, lang)}`;
    const plus = (f: Frac) => (isZero(f) ? '' : ` ${sign(f) < 0 ? '-' : '+'} ${tex(sign(f) < 0 ? neg(f) : f, lang)}`);
    const form = `f(x) = ${front}${bracket}${tail}`;
    const steps: Step[] = [{ say: pick(lang, 'Normalform', 'Standard form'), tex: [`f(x) = ${poly([a, b, c], lang)}`] }];
    if (!isZero(b)) {
      if (!isOne(a)) steps.push({ say: pick(lang, `${plain(a, lang)} vor x² und x ausklammern`, `Take ${plain(a, lang)} out of x² and x`), tex: [`f(x) = ${front}(${poly([ONE, p, ZERO], lang)})${plus(c)}`] });
      steps.push(
        { say: pick(lang, 'Die Hälfte der Zahl vor x quadrieren, dazutun und wieder abziehen', 'Square half the number before x, add it and take it away again'), tex: [`\\left(\\frac{${tex(p, lang)}}{2}\\right)^2 = ${tex(sq, lang)}`, `f(x) = ${inner(`${poly([ONE, p, ZERO], lang)} + ${tex(sq, lang)} - ${tex(sq, lang)}`)}${plus(c)}`] },
        { say: pick(lang, 'Die ersten drei Teile sind eine binomische Formel', 'The first three parts are a square'), tex: [`f(x) = ${inner(`${bracket} - ${tex(sq, lang)}`)}${plus(c)}`] }
      );
      steps.push({ say: pick(lang, 'Klammer auflösen und zusammenfassen', 'Open the bracket and add up'), tex: [...(isOne(a) ? [] : [`f(x) = ${front}${bracket}${plus(neg(mul(a, sq)))}${plus(c)}`]), form] });
    } else steps.push({ say: pick(lang, 'Kein x, also ist das schon die Scheitelpunktform', 'No x, so this is the vertex form already'), tex: [form] });
    steps.push({ say: sign(a) > 0 ? pick(lang, 'Vor der Klammer steht Plus: nach oben offen, der Scheitelpunkt ist der tiefste Punkt.', 'Plus before the bracket: open to the top, the vertex is the lowest point.') : pick(lang, 'Vor der Klammer steht Minus: nach unten offen, der Scheitelpunkt ist der höchste Punkt.', 'Minus before the bracket: open to the bottom, the vertex is the highest point.'), tex: [`S${point(tex(d, lang), tex(e, lang))}`] });
    const s: [number, number] = [toNumber(d), toNumber(e)];
    return { result: [form, `S${point(tex(d, lang), tex(e, lang))}`], steps, graph: { functions: [{ expr: drawn([a, b, c]), label: 'f' }], points: [s], ...windowFor([s, [0, toNumber(c)], [2 * s[0], toNumber(c)]]) } };
  }
};

const line: Tool = {
  id: 'line',
  sign: 'm',
  shelf: 'maths',
  de: 'Gerade durch zwei Punkte',
  en: 'Line through two points',
  about: { de: 'Steigung, Gleichung, Nullstelle und Winkel', en: 'Slope, equation, zero and angle' },
  words: 'lineare funktion steigung m b y-achsenabschnitt geradengleichung linear function slope intercept',
  fields: [num('x1', '1'), num('y1', '2'), num('x2', '4'), num('y2', '8')],
  rows: [
    [{ tex: 'P_1(' }, 'x1', { tex: '\\mid' }, 'y1', { tex: ')' }],
    [{ tex: 'P_2(' }, 'x2', { tex: '\\mid' }, 'y2', { tex: ')' }]
  ],
  solve(values, lang): Answer {
    const got = readAll(values, ['x1', 'y1', 'x2', 'y2'], lang);
    if (isWrong(got)) return got;
    const { x1, y1, x2, y2 } = got;
    if (isZero(sub(x2, x1))) return { field: 'x2', why: isZero(sub(y2, y1)) ? pick(lang, 'Das ist zweimal derselbe Punkt.', 'That is the same point twice.') : pick(lang, 'Beide Punkte liegen senkrecht übereinander. Das ist keine Funktion.', 'Both points lie above each other. That is no function.') };
    const m = div(sub(y2, y1), sub(x2, x1));
    const b = sub(y1, mul(m, x1));
    const eq = `f(x) = ${poly([m, b], lang)}`;
    const steps: Step[] = [
      { say: pick(lang, 'Steigung aus beiden Punkten', 'Slope from both points'), tex: [`m = \\frac{y_2 - y_1}{x_2 - x_1} = \\frac{${tex(y2, lang)} - ${texIn(y1, lang)}}{${tex(x2, lang)} - ${texIn(x1, lang)}} = ${tex(m, lang)}`] },
      { say: pick(lang, 'Einen Punkt einsetzen und nach b auflösen', 'Put in one point and solve for b'), tex: [`y = m \\cdot x + b`, `${tex(y1, lang)} = ${tex(m, lang)} \\cdot ${texIn(x1, lang)} + b`, `b = ${tex(b, lang)}`] },
      { say: pick(lang, 'Gleichung', 'Equation'), tex: [eq] },
      { say: pick(lang, 'Probe mit dem anderen Punkt', 'Check with the other point'), tex: [`f(${tex(x2, lang)}) = ${tex(m, lang)} \\cdot ${texIn(x2, lang)} ${sign(b) < 0 ? '-' : '+'} ${tex(sign(b) < 0 ? neg(b) : b, lang)} = ${tex(add(mul(m, x2), b), lang)}`] }
    ];
    if (!isZero(m)) steps.push({ say: pick(lang, 'Nullstelle', 'Zero'), tex: [`${poly([m, b], lang)} = 0 \\;\\Rightarrow\\; x = ${tex(div(neg(b), m), lang)}`] });
    else steps.push({ say: isZero(b) ? pick(lang, 'Die Gerade ist die x-Achse.', 'The line is the x axis.') : pick(lang, 'Die Gerade ist waagerecht und hat keine Nullstelle.', 'The line is level and has no zero.') });
    steps.push({ say: pick(lang, 'Winkel zur x-Achse', 'Angle to the x axis'), tex: [`\\alpha = \\arctan(${tex(m, lang)}) \\approx ${about((Math.atan(toNumber(m)) * 180) / Math.PI, lang, 1)}^\\circ`] });
    const pts: [number, number][] = [[toNumber(x1), toNumber(y1)], [toNumber(x2), toNumber(y2)]];
    return { result: [eq], steps, graph: { functions: [{ expr: drawn([m, b]), label: 'f' }], points: pts, ...windowFor([...pts, [0, toNumber(b)]]) } };
  }
};

// ---------- linear systems ----------

const NAMES = ['x', 'y', 'z'];
const ROMAN = ['I', 'II', 'III'];

function systemTex(rows: Frac[][], lang: Lang): string {
  const n = rows.length;
  const lines = rows.map((r, k) => {
    let begun = false;
    const left = r.slice(0, n).map((c, i) => {
      // Two cells for each unknown, its sign and the rest, so that they stand below each other.
      if (isZero(c)) return i === n - 1 && !begun ? '&&0' : '&&';
      const size = c.n < 0n ? neg(c) : c;
      const mark = begun ? `{}${c.n < 0n ? '-' : '+'}{}` : c.n < 0n ? '-' : '';
      begun = true;
      return `&${mark}&${isOne(size) ? '' : tex(size, lang)}${NAMES[i]}`;
    });
    return `\\text{${ROMAN[k]}}\\quad ${left.join('')}&{}= ${tex(r[n]!, lang)}`;
  });
  return `\\begin{alignedat}{${n + 1}} ${lines.join(' \\\\ ')} \\end{alignedat}`;
}

/** Gauss, one unknown after the other, with exact numbers. */
function gauss(start: Frac[][], lang: Lang): Answer {
  const n = start.length;
  const rows = start.map((r) => [...r]);
  const steps: Step[] = [{ say: pick(lang, 'Gleichungssystem', 'System of equations'), tex: [systemTex(rows, lang)] }];
  let row = 0;
  const lead: number[] = [];
  for (let col = 0; col < n && row < n; col++) {
    const from = rows.findIndex((r, i) => i >= row && !isZero(r[col]!));
    if (from < 0) continue;
    if (from !== row) {
      [rows[row], rows[from]] = [rows[from]!, rows[row]!];
      steps.push({ say: pick(lang, `Zeile ${ROMAN[row]} und ${ROMAN[from]} tauschen`, `Swap rows ${ROMAN[row]} and ${ROMAN[from]}`), tex: [systemTex(rows, lang)] });
    }
    const did: string[] = [];
    for (let i = row + 1; i < n; i++) {
      if (isZero(rows[i]![col]!)) continue;
      const k = div(rows[i]![col]!, rows[row]![col]!);
      rows[i] = rows[i]!.map((c, j) => sub(c, mul(k, rows[row]![j]!)));
      const size = sign(k) < 0 ? neg(k) : k;
      did.push(`\\text{${ROMAN[i]}} ${sign(k) < 0 ? '+' : '-'} ${isOne(size) ? '' : `${tex(size, lang)} \\cdot `}\\text{${ROMAN[row]}}`);
    }
    if (did.length > 0) steps.push({ say: pick(lang, `${NAMES[col]} aus den Zeilen darunter entfernen`, `Remove ${NAMES[col]} from the rows below`), tex: [did.join(' \\qquad '), systemTex(rows, lang)] });
    lead.push(col);
    row++;
  }
  const clash = rows.find((r) => r.slice(0, n).every(isZero) && !isZero(r[n]!));
  if (clash) {
    steps.push({ say: pick(lang, 'Diese Zeile kann nicht stimmen. Es gibt keine Lösung.', 'This row cannot be true. There is no solution.'), tex: [`0 = ${tex(clash[n]!, lang)}`] });
    return { result: [], words: [pick(lang, 'Keine Lösung', 'No solution')], steps };
  }
  if (row < n) {
    steps.push({ say: pick(lang, 'Es bleiben weniger Gleichungen als Unbekannte. Es gibt unendlich viele Lösungen.', 'Fewer equations than unknowns are left. There are infinitely many solutions.') });
    return { result: [], words: [pick(lang, 'Unendlich viele Lösungen', 'Infinitely many solutions')], steps };
  }
  const x: Frac[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const r = rows[i]!;
    let rest = r[n]!;
    for (let j = i + 1; j < n; j++) rest = sub(rest, mul(r[j]!, x[j]!));
    x[i] = div(rest, r[i]!);
    const put = r.slice(i + 1, n).map((c, k) => (isZero(c) ? '' : ` ${sign(c) < 0 ? '-' : '+'} ${isOne(sign(c) < 0 ? neg(c) : c) ? '' : `${tex(sign(c) < 0 ? neg(c) : c, lang)} \\cdot `}${texIn(x[i + 1 + k]!, lang)}`)).join('');
    const own = `${isOne(r[i]!) ? '' : isOne(neg(r[i]!)) ? '-' : tex(r[i]!, lang)}${NAMES[i]}`;
    steps.push({ say: put ? pick(lang, `In Zeile ${ROMAN[i]} einsetzen und nach ${NAMES[i]} auflösen`, `Put it into row ${ROMAN[i]} and solve for ${NAMES[i]}`) : pick(lang, `Zeile ${ROMAN[i]} nach ${NAMES[i]} auflösen`, `Solve row ${ROMAN[i]} for ${NAMES[i]}`), tex: [`${own}${put} = ${tex(r[n]!, lang)} \\;\\Rightarrow\\; ${NAMES[i]} = ${tex(x[i]!, lang)}`] });
  }
  const first = start[0]!;
  const parts = first.slice(0, n).map((c, i) => (isZero(c) ? '' : `${texIn(c, lang)} \\cdot ${texIn(x[i]!, lang)}`)).filter(Boolean);
  steps.push({ say: pick(lang, 'Probe in der ersten Gleichung', 'Check in the first equation'), tex: [`${parts.join(' + ') || '0'} = ${tex(first.slice(0, n).reduce((s, c, i) => add(s, mul(c, x[i]!)), ZERO), lang)}`] });
  return { result: [x.map((v, i) => `${NAMES[i]} = ${tex(v, lang)}`).join(' \\qquad ')], steps };
}

const system = (n: 2 | 3, start: string[][]): Tool => {
  const ids = Array.from({ length: n }, (_, r) => [...'abc'.slice(0, n), 'd'].map((c) => `${c}${r + 1}`));
  return {
    id: `system${n}`,
    sign: n === 2 ? 'x, y' : 'x y z',
    shelf: 'maths',
    de: `Gleichungssystem mit ${n} Unbekannten`,
    en: `System of ${n} equations`,
    about: { de: 'Gauß-Verfahren, Zeile für Zeile', en: 'Gaussian elimination, row by row' },
    words: 'lgs gauß gauss additionsverfahren einsetzungsverfahren linear system elimination simultaneous',
    fields: ids.flatMap((r, i) => r.map((id, j) => num(id, start[i]![j]!, `${j < n ? NAMES[j] : '='} (${ROMAN[i]})`))),
    rows: ids.map((r) => r.flatMap((id, j): (string | { tex: string })[] => (j === n ? [id] : [id, { tex: `${NAMES[j]}\\,${j === n - 1 ? '=' : '+'}` }]))),
    solve(values, lang): Answer {
      const got = readAll(values, ids.flat(), lang);
      return isWrong(got) ? got : gauss(ids.map((r) => r.map((id) => got[id]!)), lang);
    }
  };
};

// ---------- fractions ----------

const wholeOnly = (values: Record<string, string>, ids: string[], lang: Lang, min = -1_000_000_000): Record<string, bigint> | Wrong => {
  const out: Record<string, bigint> = {};
  for (const id of ids) {
    const s = (values[id] ?? '').replace(/[−–]/g, '-').trim();
    if (!/^-?\d{1,10}$/.test(s) || Number(s) < min) return { field: id, why: s === '' ? pick(lang, 'Hier fehlt eine Zahl.', 'A number is missing here.') : pick(lang, min >= 1 ? 'Hier passt nur eine ganze Zahl ab 1.' : 'Hier passt nur eine ganze Zahl.', min >= 1 ? 'Only a whole number from 1 fits here.' : 'Only a whole number fits here.') };
    out[id] = BigInt(s);
  }
  return out;
};
const over = (n: bigint, d: bigint) => `\\frac{${n}}{${d}}`;

const fractions: Tool = {
  id: 'fractions',
  sign: '¾',
  shelf: 'maths',
  de: 'Brüche rechnen',
  en: 'Fractions',
  about: { de: 'Plus, minus, mal und geteilt, dann kürzen', en: 'Add, subtract, multiply, divide, then shorten' },
  words: 'bruchrechnung hauptnenner kürzen erweitern kehrwert fraction common denominator shorten',
  fields: [num('n1', '3', 'Zähler 1', 'Numerator 1'), num('d1', '4', 'Nenner 1', 'Denominator 1'), { id: 'op', label: { de: 'Rechenart', en: 'Operation' }, start: '+', kind: 'choice', options: [{ id: '+', de: '+', en: '+' }, { id: '-', de: '−', en: '−' }, { id: '*', de: '·', en: '·' }, { id: '/', de: ':', en: ':' }] }, num('n2', '5', 'Zähler 2', 'Numerator 2'), num('d2', '6', 'Nenner 2', 'Denominator 2')],
  rows: [['n1/d1', 'op', 'n2/d2']],
  solve(values, lang): Answer {
    const got = wholeOnly(values, ['n1', 'd1', 'n2', 'd2'], lang);
    if ('why' in got) return got as Wrong;
    const { n1, d1, n2, d2 } = got as Record<'n1' | 'd1' | 'n2' | 'd2', bigint>;
    for (const [id, v] of [['d1', d1], ['d2', d2]] as const) if (v === 0n) return { field: id, why: pick(lang, 'Unten darf keine 0 stehen.', 'There must be no 0 below the line.') };
    const op = values.op ?? '+';
    if (op === '/' && n2 === 0n) return { field: 'n2', why: pick(lang, 'Durch 0 kann man nicht teilen.', 'You cannot divide by 0.') };
    const steps: Step[] = [];
    let [n, d] = [0n, 1n];
    if (op === '+' || op === '-') {
      const [a1, a2] = [d1 < 0n ? -d1 : d1, d2 < 0n ? -d2 : d2];
      const [m1, m2] = [d1 < 0n ? -n1 : n1, d2 < 0n ? -n2 : n2];
      const common = (a1 * a2) / gcd(a1, a2);
      const [e1, e2] = [common / a1, common / a2];
      if (a1 !== a2) steps.push({ say: pick(lang, `Hauptnenner von ${a1} und ${a2} suchen: ${common}`, `Find the common denominator of ${a1} and ${a2}: ${common}`), tex: [`${over(m1, a1)} = \\frac{${m1} \\cdot ${e1}}{${a1} \\cdot ${e1}} = ${over(m1 * e1, common)}`, `${over(m2, a2)} = \\frac{${m2} \\cdot ${e2}}{${a2} \\cdot ${e2}} = ${over(m2 * e2, common)}`] });
      [n, d] = [op === '+' ? m1 * e1 + m2 * e2 : m1 * e1 - m2 * e2, common];
      const second = m2 * e2 < 0n ? `(${m2 * e2})` : `${m2 * e2}`;
      steps.push({ say: op === '+' ? pick(lang, 'Die Zähler addieren, der Nenner bleibt', 'Add the numerators, the denominator stays') : pick(lang, 'Die Zähler abziehen, der Nenner bleibt', 'Subtract the numerators, the denominator stays'), tex: [`\\frac{${m1 * e1} ${op} ${second}}{${common}} = ${over(n, d)}`] });
    } else {
      const [t, b] = op === '*' ? [n2, d2] : [d2, n2];
      if (op === '/') steps.push({ say: pick(lang, 'Teilen heißt mit dem Kehrwert malnehmen', 'To divide, multiply by the reciprocal'), tex: [`${over(n1, d1)} : ${over(n2, d2)} = ${over(n1, d1)} \\cdot ${over(t, b)}`] });
      [n, d] = [n1 * t, d1 * b];
      const paren = (x: bigint) => (x < 0n ? `(${x})` : `${x}`);
      steps.push({ say: pick(lang, 'Zähler mal Zähler, Nenner mal Nenner', 'Top times top, bottom times bottom'), tex: [`\\frac{${n1} \\cdot ${paren(t)}}{${d1} \\cdot ${paren(b)}} = ${over(n, d)}`] });
    }
    const end = frac(n, d);
    const g = gcd(n, d);
    const asFrac = end.d === 1n ? `${end.n}` : `${end.n < 0n ? '-' : ''}${over(end.n < 0n ? -end.n : end.n, end.d)}`;
    if (g > 1n) steps.push({ say: pick(lang, `Mit ${g} kürzen`, `Shorten by ${g}`), tex: [`${over(n, d)} = ${asFrac}`] });
    const size = end.n < 0n ? -end.n : end.n;
    if (end.d !== 1n && size > end.d) steps.push({ say: pick(lang, 'Als gemischte Zahl', 'As a mixed number'), tex: [`${end.n < 0n ? '-' : ''}${size / end.d}\\,${over(size % end.d, end.d)}`] });
    const exact = end.d === 1n ? '' : tex(end, lang).includes('frac') ? ` \\approx ${about(toNumber(end), lang, 4)}` : ` = ${tex(end, lang)}`;
    return { result: [`${over(n1, d1)} ${op === '*' ? '\\cdot' : op === '/' ? ':' : op} ${over(n2, d2)} = ${asFrac}${exact}`], steps };
  }
};

function factorsOf(n: bigint): [bigint, number][] {
  const out: [bigint, number][] = [];
  for (let f = 2n; f * f <= n; f += f === 2n ? 1n : 2n) {
    let k = 0;
    while (n % f === 0n) (n /= f), k++;
    if (k) out.push([f, k]);
  }
  if (n > 1n) out.push([n, 1]);
  return out;
}

const common: Tool = {
  id: 'gcd',
  sign: 'ggT',
  shelf: 'maths',
  de: 'ggT und kgV',
  en: 'GCD and LCM',
  about: { de: 'Mit Euklid und mit Primfaktoren', en: 'With Euclid and with prime factors' },
  words: 'größter gemeinsamer teiler kleinstes gemeinsames vielfaches primfaktorzerlegung euklid greatest common divisor least common multiple prime',
  fields: [num('a', '84', 'Erste Zahl', 'First number'), num('b', '60', 'Zweite Zahl', 'Second number')],
  rows: [['a', { tex: '\\text{,}' }, 'b']],
  solve(values, lang): Answer {
    const got = wholeOnly(values, ['a', 'b'], lang, 1);
    if ('why' in got) return got as Wrong;
    const { a, b } = got as Record<'a' | 'b', bigint>;
    const g = gcd(a, b);
    const l = (a / g) * b;
    const lines: string[] = [];
    let [x, y] = a >= b ? [a, b] : [b, a];
    while (y) {
      lines.push(`${x} = ${x / y} \\cdot ${y} + ${x % y}`);
      [x, y] = [y, x % y];
    }
    const primes = (n: bigint) => factorsOf(n).map(([f, k]) => (k > 1 ? `${f}^{${k}}` : `${f}`)).join(' \\cdot ') || '1';
    const [G, L] = lang === 'de' ? ['ggT', 'kgV'] : ['GCD', 'LCM'];
    return {
      result: [`\\text{${G}} = ${g}`, `\\text{${L}} = ${l}`],
      steps: [
        { say: pick(lang, 'Euklid: teilen mit Rest, bis der Rest 0 ist', 'Euclid: divide with remainder until it is 0'), tex: lines },
        { say: pick(lang, `Der letzte Rest vor der 0 ist der ${G}`, `The last remainder before 0 is the ${G}`), tex: [`\\text{${G}} = ${g}`] },
        { say: pick(lang, `Das ${L} ist das Produkt geteilt durch den ${G}`, `The ${L} is the product divided by the ${G}`), tex: [`\\text{${L}} = \\frac{${a} \\cdot ${b}}{${g}} = ${l}`] },
        { say: pick(lang, 'Zum Vergleich in Primfaktoren', 'To compare, in prime factors'), tex: [`${a} = ${primes(a)}`, `${b} = ${primes(b)}`] }
      ]
    };
  }
};

// ---------- curve sketching ----------

/** A root of a cubic that is a whole number or a simple fraction, tried the way it is done by hand. */
function guess(coefs: Frac[]): Frac | null {
  const scale = coefs.reduce((m, c) => (m * c.d) / gcd(m, c.d), 1n);
  const [first, last] = [coefs[0]!, coefs.at(-1)!].map((c) => (c.n * scale) / c.d).map((v) => (v < 0n ? -v : v));
  for (let q = 1n; q <= 12n; q++) {
    if (first! % q !== 0n) continue;
    for (let p = 1n; p <= 200n && p <= last!; p++) {
      if (last! % p !== 0n) continue;
      for (const s of [1n, -1n]) if (isZero(at(coefs, frac(s * p, q)))) return frac(s * p, q);
    }
  }
  return null;
}

/** Every real root between the turning points, by halving. */
function numeric(coefs: Frac[], turns: number[]): number[] {
  const far = 1 + Math.max(...coefs.slice(1).map((c) => Math.abs(toNumber(c) / toNumber(coefs[0]!))));
  const cuts = [-far, ...turns.filter((v) => Math.abs(v) < far).sort((a, b) => a - b), far];
  const out: number[] = [];
  for (let i = 1; i < cuts.length; i++) {
    let [lo, hi] = [cuts[i - 1]!, cuts[i]!];
    if (atNum(coefs, lo) * atNum(coefs, hi) > 0) continue;
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if (atNum(coefs, lo) * atNum(coefs, mid) <= 0) hi = mid;
      else lo = mid;
    }
    out.push((lo + hi) / 2);
  }
  return out;
}

/** The zeros of a polynomial up to x³, by hand as far as that goes. */
export function zerosOfPoly(f: Frac[], lang: Lang): { roots: Root[]; steps: Step[] } {
  while (f.length > 1 && isZero(f[0]!)) f = f.slice(1);
  const steps: Step[] = [{ say: pick(lang, 'Nullstellen: f(x) = 0', 'Zeros: f(x) = 0'), tex: [`${poly(f, lang)} = 0`] }];
  if (f.length <= 3) {
    const [a, b, c] = [f.at(-3) ?? ZERO, f.at(-2) ?? ZERO, f.at(-1)!];
    const way = quadratic(a, b, c, lang);
    return { roots: way.roots, steps: [...steps, ...way.steps] };
  }
  const start = isZero(f[3]!) ? ZERO : guess(f);
  if (!start) {
    const d1 = slope(f);
    const roots = numeric(f, quadratic(d1[0]!, d1[1]!, d1[2]!, lang).roots.map((r) => r.v)).map((v): Root => ({ v, tex: about(v, lang) }));
    return { roots, steps: [...steps, { say: pick(lang, 'Keine einfache Nullstelle zu finden. Mit einer Näherung, wie der Taschenrechner:', 'There is no simple zero to find. By approximation, like a pocket calculator:'), tex: roots.map((r, i) => `x_${i + 1} \\approx ${r.tex}`) }] };
  }
  const b1 = add(f[1]!, mul(f[0]!, start));
  const rest = [f[0]!, b1, add(f[2]!, mul(b1, start))];
  if (isZero(start)) steps.push({ say: pick(lang, 'x ausklammern, also ist 0 eine Nullstelle', 'Take out x, so 0 is a zero'), tex: [`x \\cdot (${poly(rest, lang)}) = 0`] });
  else steps.push({ say: pick(lang, `Eine Nullstelle durch Probieren: ${plain(start, lang)}`, `One zero by trying: ${plain(start, lang)}`), tex: [`f(${tex(start, lang)}) = 0`] }, { say: pick(lang, 'Polynomdivision', 'Polynomial division'), tex: [`(${poly(f, lang)}) : (${poly([ONE, neg(start)], lang)}) = ${poly(rest, lang)}`] });
  const way = quadratic(rest[0]!, rest[1]!, rest[2]!, lang);
  steps.push({ say: pick(lang, 'Der Rest ist eine quadratische Gleichung', 'What is left is a quadratic equation'), tex: [`${poly(rest, lang)} = 0`] }, ...way.steps);
  return { roots: [known(start, lang), ...way.roots].filter((r, i, all) => all.findIndex((o) => Math.abs(o.v - r.v) < 1e-9) === i).sort((a, b) => a.v - b.v), steps };
}

const curve: Tool = {
  id: 'curve',
  sign: 'f′',
  shelf: 'maths',
  de: 'Kurvendiskussion',
  en: 'Curve sketching',
  about: { de: 'Ableitungen, Nullstellen, Hoch-, Tief- und Wendepunkte bis x³', en: 'Derivatives, zeros, high, low and turning points up to x³' },
  words: 'ableitung extrempunkte hochpunkt tiefpunkt wendepunkt nullstellen polynom ganzrational derivative extrema inflection polynomial analysis differentialrechnung',
  fields: [num('a', '1'), num('b', '-3'), num('c', '0'), num('d', '2')],
  rows: [[{ tex: 'f(x) =' }, 'a', { tex: 'x^3\\,+' }, 'b', { tex: 'x^2\\,+' }, 'c', { tex: 'x\\,+' }, 'd']],
  solve(values, lang): Answer {
    const got = readAll(values, ['a', 'b', 'c', 'd'], lang);
    if (isWrong(got)) return got;
    let f = [got.a, got.b, got.c, got.d];
    while (f.length > 1 && isZero(f[0]!)) f = f.slice(1);
    if (f.length < 3) return { field: 'a', why: pick(lang, 'Vor x³ oder x² muss eine Zahl stehen. Für eine Gerade gibt es ein eigenes Werkzeug.', 'There has to be a number before x³ or x². For a line there is a tool of its own.') };
    const deg = f.length - 1;
    const d1 = slope(f);
    const d2 = slope(d1);
    const d3 = deg === 3 ? slope(d2) : [];
    const steps: Step[] = [
      { say: pick(lang, 'Ableitungen: Hochzahl nach vorn, dann um 1 kleiner', 'Derivatives: bring the power to the front, then make it 1 smaller'), tex: [`f(x) = ${poly(f, lang)}`, `f'(x) = ${poly(d1, lang)}`, `f''(x) = ${poly(d2, lang)}`, ...(deg === 3 ? [`f'''(x) = ${poly(d3, lang)}`] : [])] }
    ];

    const [even, odd] = [f.every((c, i) => (deg - i) % 2 === 0 || isZero(c)), f.every((c, i) => (deg - i) % 2 === 1 || isZero(c))];
    steps.push({ say: even ? pick(lang, 'Nur gerade Hochzahlen: symmetrisch zur y-Achse.', 'Only even powers: symmetric to the y axis.') : odd ? pick(lang, 'Nur ungerade Hochzahlen: symmetrisch zum Ursprung.', 'Only odd powers: symmetric to the origin.') : pick(lang, 'Gerade und ungerade Hochzahlen gemischt: keine einfache Symmetrie.', 'Even and odd powers mixed: no simple symmetry.') });
    const up = sign(f[0]!) > 0;
    const end = (s: boolean) => (s ? '\\infty' : '-\\infty');
    steps.push({ say: pick(lang, 'Ganz außen zählt nur die höchste Hochzahl', 'Far out only the highest power counts'), tex: [`x \\to \\infty: \\; f(x) \\to ${end(up)}`, `x \\to -\\infty: \\; f(x) \\to ${end(deg === 2 ? up : !up)}`] });
    steps.push({ say: pick(lang, 'Schnittpunkt mit der y-Achse', 'Where it meets the y axis'), tex: [`f(0) = ${tex(f.at(-1)!, lang)}`] });

    // zeros
    const turning = quadratic(deg === 3 ? d1[0]! : ZERO, d1.at(-2)!, d1.at(-1)!, lang);
    const { roots: zeros, steps: zero } = zerosOfPoly(f, lang);
    steps.push(...zero);

    // extrema
    const y = (r: Root): string => (r.f ? tex(at(f, r.f), lang) : about(atNum(f, r.v), lang));
    const LOW = pick(lang, 'T', 'L');
    const BEND = pick(lang, 'W', 'I');
    const extra: { kind: string; x: Root }[] = [];
    steps.push({ say: pick(lang, "Extrempunkte: f'(x) = 0", "Extrema: f'(x) = 0"), tex: [`${poly(d1, lang)} = 0`] }, ...turning.steps);
    for (const r of turning.roots) {
      const bend = r.f ? toNumber(at(d2, r.f)) : atNum(d2, r.v);
      const value = r.f ? tex(at(d2, r.f), lang) : about(bend, lang);
      if (Math.abs(bend) < 1e-12) {
        steps.push({ say: pick(lang, 'Die zweite Ableitung ist auch 0. Das ist ein Sattelpunkt, kein Extrempunkt.', 'The second derivative is 0 as well. This is a saddle point, no extremum.'), tex: [`f''(${short(r, lang)}) = 0`] });
        continue;
      }
      const kind = bend < 0 ? 'H' : LOW;
      extra.push({ kind, x: r });
      steps.push({ say: kind === 'H' ? pick(lang, 'Zweite Ableitung negativ: Hochpunkt', 'Second derivative negative: high point') : pick(lang, 'Zweite Ableitung positiv: Tiefpunkt', 'Second derivative positive: low point'), tex: [`f''(${short(r, lang)}) ${r.f ? '=' : '\\approx'} ${value} ${bend < 0 ? '<' : '>'} 0`, `f(${short(r, lang)}) ${r.f ? '=' : '\\approx'} ${y(r)} \\;\\Rightarrow\\; ${kind}${point(short(r, lang), y(r))}`] });
    }
    if (turning.roots.length === 0) steps.push({ say: pick(lang, 'Es gibt keine Extrempunkte.', 'There are no extrema.') });

    // point of inflection
    const bends: Root[] = [];
    if (deg === 3) {
      const w = div(neg(d2[1]!), d2[0]!);
      const r = known(w, lang);
      bends.push(r);
      steps.push({ say: pick(lang, "Wendepunkt: f''(x) = 0, und f''' ist nicht 0", "Point of inflection: f''(x) = 0, and f''' is not 0"), tex: [`${poly(d2, lang)} = 0 \\;\\Rightarrow\\; x = ${r.tex}`, `f(${r.tex}) = ${y(r)} \\;\\Rightarrow\\; ${BEND}${point(r.tex, y(r))}`] });
    } else steps.push({ say: pick(lang, 'Eine Parabel hat keinen Wendepunkt.', 'A parabola has no point of inflection.') });

    const marks: [number, number][] = [...zeros.map((r): [number, number] => [r.v, 0]), ...[...extra.map((e) => e.x), ...bends].map((r): [number, number] => [r.v, atNum(f, r.v)])];
    return {
      result: [
        zeros.length ? `\\text{${pick(lang, 'Nullstellen', 'Zeros')}: } ${zeros.map((r) => `{${short(r, lang)}}`).join(' ;\\; ')}` : `\\text{${pick(lang, 'Keine Nullstelle', 'No zero')}}`,
        ...extra.map((e) => `${e.kind}${point(short(e.x, lang), y(e.x))}`),
        ...bends.map((r) => `${BEND}${point(r.tex, y(r))}`)
      ],
      steps,
      graph: { functions: [{ expr: drawn(f), label: 'f' }], points: marks, ...windowFor([...marks, [0, toNumber(f.at(-1)!)]]) }
    };
  }
};

export const MATHS_TOOLS: Tool[] = [
  quad,
  parabola,
  line,
  system(2, [['2', '3', '13'], ['4', '-1', '5']]),
  system(3, [['1', '1', '1', '6'], ['2', '-1', '3', '9'], ['1', '2', '-1', '2']]),
  curve,
  fractions,
  common
];
