// What stands out on drawn functions: where they cross the axes, turn, and meet.

export type Mark = { kind: 'zero' | 'max' | 'min' | 'start'; of: number; x: number; y: number } | { kind: 'meet'; of: number; with: number; x: number; y: number };

type Fn = (x: number) => number;

/** Close to a tidy number it is that number. */
const tidy = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return Math.abs(r - v) < 1e-7 ? (r === 0 ? 0 : r) : v;
};

/** Where a function is 0 between x0 and x1: crossing it, or only touching it. */
export function zerosOf(f: Fn, x0: number, x1: number, samples = 1600): number[] {
  const out: number[] = [];
  const step = (x1 - x0) / samples;
  const put = (x: number) => {
    const v = tidy(x);
    if (!out.some((o) => Math.abs(o - v) < step * 0.6)) out.push(v);
  };
  // Shifted a little, so that a zero does not sit exactly on a sample.
  const at = (i: number) => x0 + step * (i + 0.137);
  const size = (x: number) => Math.max(1e-9, Math.abs(f(x - step)) + Math.abs(f(x + step)));
  for (let i = -1; i <= samples; i++) {
    let [a, b] = [at(i), at(i + 1)];
    let [fa, fb] = [f(a), f(b)];
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
    if (fa * fb < 0) {
      for (let k = 0; k < 80; k++) {
        const m = (a + b) / 2;
        const fm = f(m);
        if (fa * fm <= 0) [b, fb] = [m, fm];
        else [a, fa] = [m, fm];
      }
      const x = (a + b) / 2;
      // 1/x changes its sign too, but it jumps.
      if (Math.abs(f(tidy(x))) <= 1e-6 * size(x) + 1e-9) put(x);
      continue;
    }
    const fc = f(at(i + 2));
    if (Math.abs(fb) <= Math.abs(fa) && Math.abs(fb) <= Math.abs(fc)) {
      const x = lowest((v) => Math.abs(f(v)), a, at(i + 2));
      if (Math.abs(f(tidy(x))) < 1e-9 * (1 + size(x))) put(x);
    }
  }
  return out.filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9).sort((a, b) => a - b);
}

function lowest(f: Fn, a: number, b: number): number {
  for (let k = 0; k < 90; k++) {
    const [m, n] = [a + (b - a) / 3, b - (b - a) / 3];
    if (f(m) <= f(n)) b = n;
    else a = m;
  }
  return (a + b) / 2;
}

function turnsOf(f: Fn, x0: number, x1: number, samples = 800): { kind: 'max' | 'min'; x: number; y: number }[] {
  const out: { kind: 'max' | 'min'; x: number; y: number }[] = [];
  const step = (x1 - x0) / samples;
  const at = (i: number) => x0 + step * (i + 0.137);
  for (let i = 0; i < samples; i++) {
    const [a, b, c] = [f(at(i - 1)), f(at(i)), f(at(i + 1))];
    if (![a, b, c].every(Number.isFinite)) continue;
    const kind = b > a && b > c ? 'max' : b < a && b < c ? 'min' : null;
    if (!kind) continue;
    const raw = lowest(kind === 'min' ? f : (x) => -f(x), at(i - 1), at(i + 1));
    // The bottom is flat, so the place is only known to half the digits.
    const near = Math.round(raw * 1000) / 1000;
    const x = Math.abs(near - raw) < 2e-5 && Math.abs(f(near) - f(raw)) < 1e-8 * (1 + Math.abs(f(raw))) ? near : raw;
    const y = f(x);
    // A pole goes up and down again too, but without an end.
    if (Math.abs(y) > 50 * (1 + Math.abs(a) + Math.abs(c))) continue;
    out.push({ kind, x: x === 0 ? 0 : x, y: tidy(y) });
  }
  return out;
}

/** The marks between x0 and x1, at most `most` of each kind for one function. */
export function marksOf(fns: readonly Fn[], x0: number, x1: number, most = 6): Mark[] {
  const out: Mark[] = [];
  fns.forEach((f, of) => {
    const y = f(0);
    if (x0 <= 0 && x1 >= 0 && Number.isFinite(y)) out.push({ kind: 'start', of, x: 0, y: tidy(y) });
    // The zero line itself has no zeros to list.
    const flat = [0.31, 1.7, -2.3].every((x) => f(x0 + ((x + 3) / 6) * (x1 - x0)) === 0);
    if (!flat) for (const x of zerosOf(f, x0, x1).slice(0, most)) out.push({ kind: 'zero', of, x, y: 0 });
    for (const t of turnsOf(f, x0, x1).slice(0, most)) out.push({ ...t, of });
    fns.slice(of + 1).forEach((g, k) => {
      const same = [0.1, 0.37, 0.61, 0.83].every((p) => Math.abs(f(x0 + p * (x1 - x0)) - g(x0 + p * (x1 - x0))) < 1e-12);
      if (!same) for (const x of zerosOf((v) => f(v) - g(v), x0, x1).slice(0, most)) out.push({ kind: 'meet', of, with: of + 1 + k, x, y: tidy(f(x)) });
    });
  });
  return out;
}
