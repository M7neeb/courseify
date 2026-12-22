// What comes next: small figures walk around the edge of a frame and an arrow turns in the middle,
// each by a rule of its own. Five frames are shown and the sixth is asked. Difficulty grows with the
// number of things that move and with steps that change from frame to frame.

import { pick, sample, shuffle } from '../rng.ts';

export type Walker = 'disc' | 'square' | 'triangle' | 'arrow';
/** Where each walker is, 0 to 7 clockwise from the top left corner; for the arrow, where it points. */
export type Frame = number[];

export interface StepsSpec {
  walkers: Walker[];
  frames: Frame[];
}

type Level = 1 | 2 | 3 | 4 | 5 | 6;
type Pace = 'steady' | 'growing' | 'alternating';

const PLACES = 8;
const SHOWN = 5;
const WALKERS: Walker[] = ['disc', 'square', 'triangle', 'arrow'];
const SHAPE: Record<Level, { paces: Pace[]; b: number }> = {
  1: { paces: ['steady'], b: -2 },
  2: { paces: ['steady', 'steady'], b: -1.1 },
  3: { paces: ['steady', 'steady', 'steady'], b: -0.2 },
  4: { paces: ['steady', 'alternating'], b: 0.7 },
  5: { paces: ['steady', 'steady', 'growing'], b: 1.5 },
  6: { paces: ['steady', 'alternating', 'growing'], b: 2.3 }
};

const wrap = (v: number) => ((v % PLACES) + PLACES) % PLACES;

/** Where one walker can be next: steady or steadily growing steps, or two steps taking turns. */
function nextPlaces(path: number[]): Set<number> {
  const steps = path.slice(1).map((v, i) => wrap(v - path[i]));
  const last = path[path.length - 1];
  const out = new Set<number>();
  const growth = wrap(steps[1] - steps[0]);
  if (steps.every((s, i) => i === 0 || wrap(s - steps[i - 1]) === growth)) out.add(wrap(last + steps[steps.length - 1] + growth));
  if (steps.every((s, i) => i < 2 || s === steps[i - 2])) out.add(wrap(last + steps[steps.length - 2]));
  return out;
}

export function solveSteps(spec: StepsSpec, options: Frame[]): number[] {
  const allowed = spec.walkers.map((_, w) => nextPlaces(spec.frames.map((f) => f[w])));
  return options.map((o, i) => (o.every((v, w) => allowed[w].has(v)) ? i : -1)).filter((i) => i >= 0);
}

function walk(rng: () => number, pace: Pace): number[] {
  const dir = pick(rng, [1, -1]);
  const first = pick(rng, [1, 2, 3]);
  const second = pick(rng, [1, 2, 3, -1, -2].filter((s) => s !== first));
  const path = [Math.floor(rng() * PLACES)];
  for (let i = 0; i < SHOWN; i++) {
    const step = pace === 'steady' ? first : pace === 'growing' ? 1 + i : i % 2 ? second : first;
    path.push(wrap(path[i] + dir * step));
  }
  return path;
}

/** Two figures in one place would hide each other. The arrow has the middle to itself. */
function clash(walkers: Walker[], frame: Frame): boolean {
  const places = frame.filter((_, w) => walkers[w] !== 'arrow');
  return new Set(places).size < places.length;
}

export function generateSteps(rng: () => number, level: Level): { spec: StepsSpec; options: Frame[]; answer: number; template: string; b: number } {
  const { paces, b } = SHAPE[level];
  for (let attempt = 0; attempt < 5000; attempt++) {
    const walkers = sample(rng, WALKERS, paces.length);
    const paths = paces.map((p) => walk(rng, p));
    const all: Frame[] = Array.from({ length: SHOWN + 1 }, (_, i) => paths.map((p) => p[i]));
    const right = all[SHOWN];
    // Every mix of right and wrong places, so no option stands out as the one most like the rest.
    const perWalker = [[8], [2, 4], [2, 2, 2]][walkers.length - 1];
    const values = right.map((v, w) => [v, ...sample(rng, [1, 2, 3, 4, 5, 6, 7], perWalker[w] - 1).map((d) => wrap(v + d))]);
    const options = shuffle(rng, values.reduce<Frame[]>((made, list) => made.flatMap((f) => list.map((v) => [...f, v])), [[]]));
    if ([...all, ...options].some((f) => clash(walkers, f))) continue;
    const spec: StepsSpec = { walkers, frames: all.slice(0, SHOWN) };
    const answer = options.indexOf(options.find((o) => o.every((v, w) => v === right[w]))!);
    const solved = solveSteps(spec, options);
    if (solved.length !== 1 || solved[0] !== answer) continue;
    return { spec, options, answer, template: `steps-L${level}-${[...walkers].sort().join('')}`, b };
  }
  throw new Error(`no steps puzzle at level ${level}`);
}
