// Builds the frozen IQ puzzle bank: node --no-warnings scripts/build-iq-bank.ts
// Same seed, same bank. Every picture puzzle is solved again from its picture before it is kept.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeRng, shuffle } from '../src/core/iq/rng.ts';
import { encodeKey } from '../src/core/iq/key.ts';
import { solveItem } from '../src/core/iq/solve.ts';
import { WORDS } from '../src/core/iq/words.ts';
import { generateGrid, generateOdd } from '../src/core/iq/gen/matrix.ts';
import { generateSeries } from '../src/core/iq/gen/series.ts';
import { generateBalance } from '../src/core/iq/gen/balance.ts';
import { generateRotation } from '../src/core/iq/gen/rotation.ts';
import { generateFold } from '../src/core/iq/gen/fold.ts';
import { generateOverlay } from '../src/core/iq/gen/overlay.ts';
import { generateCubeNet } from '../src/core/iq/gen/cubeNet.ts';
import { generateSteps } from '../src/core/iq/gen/steps.ts';
import { generateNumberGrid } from '../src/core/iq/gen/numberGrid.ts';
import type { BankItem, IqPart, ItemType } from '../src/core/iq/types.ts';

const SEED = 20261221;
const A = 1.3;

type Made = { spec: unknown; options: unknown[]; answer: number; template: string; b: number };
type Level = 1 | 2 | 3 | 4 | 5 | 6;
type Gen = (rng: () => number, level: Level) => Made;

const PLAN: { type: ItemType; part: IqPart; gen: Gen; count: number; prefix: string }[] = [
  { type: 'grid', part: 'reasoning', gen: generateGrid as Gen, count: 30, prefix: 'grid' },
  { type: 'odd', part: 'reasoning', gen: generateOdd as Gen, count: 12, prefix: 'odd' },
  { type: 'series', part: 'numbers', gen: generateSeries as Gen, count: 22, prefix: 'ser' },
  { type: 'balance', part: 'numbers', gen: generateBalance as Gen, count: 18, prefix: 'bal' },
  { type: 'rotation', part: 'spatial', gen: generateRotation as Gen, count: 22, prefix: 'rot' },
  { type: 'cubeNet', part: 'spatial', gen: generateCubeNet as Gen, count: 18, prefix: 'net' }
];
// The practice puzzle of each part is an easy one of the first type listed for it.
const PRACTICE: Partial<Record<IqPart, ItemType>> = { reasoning: 'grid', numbers: 'series', spatial: 'rotation' };

const rng = makeRng(SEED);
const bank: BankItem[] = [];
const round = (b: number) => Math.round(b * 100) / 100;

function toItem(id: string, type: ItemType, part: IqPart, made: Made, practice: boolean): BankItem {
  const item: BankItem = {
    id,
    part,
    type,
    template: made.template,
    spec: made.spec,
    options: made.options,
    key: encodeKey(id, made.answer),
    irt: { a: A, b: round(made.b), c: 1 / made.options.length }
  };
  if (practice) item.practice = true;
  const solved = solveItem(item);
  if (solved.length !== 1 || solved[0] !== made.answer) {
    console.error(`${id}: the solver finds ${JSON.stringify(solved)}, expected [${made.answer}]`);
    process.exit(1);
  }
  return item;
}

for (const { type, part, gen, count, prefix } of PLAN) {
  const reserved = new Set<string>();
  if (PRACTICE[part] === type) {
    const made = gen(rng, 1);
    reserved.add(made.template);
    bank.push(toItem(`${prefix}-p`, type, part, made, true));
  }
  const seen = new Set<string>();
  let n = 0;
  let tries = 0;
  while (n < count) {
    if (++tries > count * 200) {
      console.error(`gave up on ${type} after ${tries} tries`);
      process.exit(1);
    }
    const level = ((n % 5) + 1) as 1 | 2 | 3 | 4 | 5;
    const made = gen(rng, level);
    if (reserved.has(made.template)) continue;
    const key = JSON.stringify(made.spec);
    if (seen.has(key)) continue;
    seen.add(key);
    n++;
    bank.push(toItem(`${prefix}-${String(n).padStart(2, '0')}`, type, part, made, false));
  }
}

for (const lang of ['en', 'de'] as const) {
  for (const w of WORDS[lang]) {
    const order = shuffle(rng, w.options.map((_, i) => i));
    const options = order.map((i) => w.options[i]);
    const answer = order.indexOf(w.answer);
    const item: BankItem = {
      id: w.id,
      part: 'words',
      type: w.type,
      lang,
      template: w.id,
      spec: { prompt: w.prompt },
      options,
      key: encodeKey(w.id, answer),
      irt: { a: A, b: round(w.b), c: 1 / options.length }
    };
    if (w.practice) item.practice = true;
    if (w.reviewed) item.reviewed = true;
    bank.push(item);
  }
}

// Added later, with a seed of their own, so the puzzles above keep their ids and pictures.
const MORE: { type: ItemType; part: IqPart; gen: Gen; count: number; prefix: string; first: number }[] = [
  { type: 'grid', part: 'reasoning', gen: generateGrid as Gen, count: 20, prefix: 'grid', first: 31 },
  { type: 'odd', part: 'reasoning', gen: generateOdd as Gen, count: 12, prefix: 'odd', first: 13 },
  { type: 'overlay', part: 'reasoning', gen: generateOverlay as Gen, count: 25, prefix: 'ovl', first: 1 },
  { type: 'rotation', part: 'spatial', gen: generateRotation as Gen, count: 10, prefix: 'rot', first: 23 },
  { type: 'cubeNet', part: 'spatial', gen: generateCubeNet as Gen, count: 12, prefix: 'net', first: 19 },
  { type: 'fold', part: 'spatial', gen: generateFold as Gen, count: 25, prefix: 'fold', first: 1 }
];
const specs = new Set(bank.map((i) => JSON.stringify(i.spec)));
const practiceTemplates = new Set(bank.filter((i) => i.practice).map((i) => i.template));
type Batch = (typeof MORE)[number];
function addBatch({ type, part, gen, count, prefix, first }: Batch, rng: () => number, levels: Level[]) {
  for (let n = 0, tries = 0; n < count; tries++) {
    if (tries > count * 200) throw new Error(`gave up on ${type}`);
    const made = gen(rng, levels[n % levels.length]);
    const key = JSON.stringify(made.spec);
    if (specs.has(key) || practiceTemplates.has(made.template)) continue;
    specs.add(key);
    bank.push(toItem(`${prefix}-${String(first + n).padStart(2, '0')}`, type, part, made, false));
    n++;
  }
}
const more = makeRng(SEED + 1);
for (const batch of MORE) addBatch(batch, more, [1, 2, 3, 4, 5]);

// The third round: two new kinds, and more hard puzzles for the test that adapts to the person.
const ROUND3: (Batch & { levels: Level[] })[] = [
  { type: 'steps', part: 'reasoning', gen: generateSteps as Gen, count: 60, prefix: 'step', first: 1, levels: [1, 2, 3, 4, 5, 6] },
  { type: 'grid', part: 'reasoning', gen: generateGrid as Gen, count: 25, prefix: 'grid', first: 51, levels: [3, 4, 5, 5, 4] },
  { type: 'overlay', part: 'reasoning', gen: generateOverlay as Gen, count: 30, prefix: 'ovl', first: 26, levels: [6, 3, 5, 6, 1, 4] },
  { type: 'numberGrid', part: 'numbers', gen: generateNumberGrid as Gen, count: 60, prefix: 'num', first: 1, levels: [1, 2, 3, 4, 5, 6] },
  { type: 'series', part: 'numbers', gen: generateSeries as Gen, count: 36, prefix: 'ser', first: 23, levels: [6, 3, 5, 6, 4, 2] },
  { type: 'balance', part: 'numbers', gen: generateBalance as Gen, count: 36, prefix: 'bal', first: 19, levels: [6, 4, 5, 6, 3, 2] },
  { type: 'rotation', part: 'spatial', gen: generateRotation as Gen, count: 24, prefix: 'rot', first: 33, levels: [6, 5, 4, 6] },
  { type: 'cubeNet', part: 'spatial', gen: generateCubeNet as Gen, count: 24, prefix: 'net', first: 31, levels: [6, 5, 4, 6] },
  { type: 'fold', part: 'spatial', gen: generateFold as Gen, count: 20, prefix: 'fold', first: 26, levels: [1, 3, 4, 5] }
];
const third = makeRng(SEED + 2);
for (const { levels, ...batch } of ROUND3) addBatch(batch, third, levels);

const out = fileURLToPath(new URL('../src/assets/iq/bank.json', import.meta.url));
writeFileSync(out, JSON.stringify(bank) + '\n');
console.log(`wrote ${bank.length} puzzles to src/assets/iq/bank.json`);
