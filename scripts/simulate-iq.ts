// How precise is a test? Simulated people take it with the app's own steps and scoring. They are made
// less tidy than the scoring assumes: five separate skills that only partly go together, puzzles that
// are easier or harder than their rule says, and whole kinds of puzzle that suit one person better.
// Prints the average width of the 95% range, how far off the score really is, and how often the range
// holds the truth.
//
//   node --no-warnings scripts/simulate-iq.ts [people] [iq | short | figures | spatial | memory] [times taken]
//
// Taken more than once, the score is the one from all the times together.

import { answer, answerSpan, currentItemId, currentSpanKind, showItem, startAttempt, testResult, together, type IqAttempt } from '../src/core/iq/attempt.ts';
import { loadBank } from '../src/core/iq/bank.ts';
import { decodeKey } from '../src/core/iq/key.ts';
import { expectedReply, nextSequence, spanIrt } from '../src/core/iq/memory.ts';
import { PLANS, type TestId } from '../src/core/iq/plans.ts';
import { makeRng } from '../src/core/iq/rng.ts';
import { pCorrect } from '../src/core/iq/score.ts';
import type { IqPart } from '../src/core/iq/types.ts';

const PEOPLE = Number(process.argv[2] ?? 400);
const TEST = (process.argv[3] ?? 'iq') as TestId;
const TIMES = Number(process.argv[4] ?? 1);
/** What each time after the first adds for practice, and how much that differs between people. */
const GAIN = [0, 0.23, 0.35];
const GAIN_SD = 0.15;
/** Off from the difficulty the rules give: per puzzle, and per kind of puzzle for each person. */
const ITEM_SD = 0.5;
const KIND_SD = 0.4;
/** Whole kinds of puzzle that are easier or harder for everybody than their rules say. */
const KIND_OFF_SD = 0.3;
/** How well a puzzle separates people, against what the scoring assumes (on a log scale). */
const SHARP_SD = 0.25;
/** Right answers lost to a slip. */
const SLIP = 0.03;
const COMMON: Record<IqPart, number> = { reasoning: 0.85, numbers: 0.82, spatial: 0.76, memory: 0.74, words: 0.74 };

const bank = loadBank();
const byId = new Map(bank.map((i) => [i.id, i]));
const rng = makeRng(20261222);
const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

const parts = PLANS[TEST].order;
const spread = Math.sqrt(parts.reduce((s, p) => s + parts.reduce((t, q) => t + (p === q ? 1 : COMMON[p] * COMMON[q]), 0), 0));

interface Tally {
  n: number;
  width: number;
  square: number;
  bias: number;
  held: number;
}
const tallies = new Map<string, Tally>();
function note(key: string, d: { iq: number; low: number; high: number }, truth: number) {
  const t = tallies.get(key) ?? { n: 0, width: 0, square: 0, bias: 0, held: 0 };
  tallies.set(key, {
    n: t.n + 1,
    width: t.width + (d.high - d.low) / 2,
    square: t.square + (d.iq - truth) ** 2,
    bias: t.bias + d.iq - truth,
    held: t.held + (d.low <= truth && truth <= d.high ? 1 : 0)
  });
}

let offset = new Map<string, number>();
let sharp = new Map<string, number>();
let kindOff = new Map<string, number>();
const succeed = (p: number) => rng() < p * (1 - SLIP);
let right = 0;
let asked = 0;
for (let person = 0; person < PEOPLE; person++) {
  if (person % 20 === 0) {
    offset = new Map(bank.map((i) => [i.id, normal() * ITEM_SD]));
    sharp = new Map(bank.map((i) => [i.id, Math.exp(normal() * SHARP_SD)]));
    kindOff = new Map();
  }
  const g = normal();
  const skill = Object.fromEntries(parts.map((p) => [p, COMMON[p] * g + Math.sqrt(1 - COMMON[p] ** 2) * normal()])) as Record<IqPart, number>;
  const kind = new Map<string, number>();
  const own = (map: Map<string, number>, type: string, sd: number) => map.get(type) ?? (map.set(type, normal() * sd), map.get(type)!);
  const taste = (type: string) => own(kind, type, KIND_SD) + own(kindOff, type, KIND_OFF_SD);
  const taken: IqAttempt[] = [];
  const seen = new Set<string>();
  for (let time = 0; time < TIMES; time++) taken.push(take(time));
  function take(time: number): IqAttempt {
    const more = time ? GAIN[Math.min(time, 2)] + normal() * GAIN_SD : 0;
    let a = startAttempt(bank, 'en', '25-39', seen, rng, new Date(time), TEST);
    while (a.current) {
      const span = currentSpanKind(a);
      if (span) {
        const shown = nextSequence(a.spans[span]!, rng);
        const ok = succeed(pCorrect(skill.memory + more + taste(span), spanIrt(span, shown.length)));
        a = answerSpan(a, bank, shown, ok ? expectedReply(span, shown) : [], time, seen);
        continue;
      }
      const item = byId.get(currentItemId(a)!)!;
      const ok = succeed(pCorrect(skill[item.part] + more + taste(item.type) - offset.get(item.id)!, { ...item.irt, a: item.irt.a * sharp.get(item.id)! }));
      const key = decodeKey(item.id, item.key);
      a = answer(showItem(a, item.id, 0), bank, ok ? key : (key + 1) % item.options.length, 20_000, false, seen);
      seen.add(item.id);
      asked++;
      if (ok) right++;
    }
    return a;
  }
  const result = TIMES > 1 ? together(taken, bank)!.result : testResult(taken[0]!, bank);
  for (const p of parts) note(p, result.parts[p]!, 100 + 15 * skill[p]);
  const truth = 100 + (15 * parts.reduce((s, p) => s + skill[p], 0)) / spread;
  note('overall', result.overall!, truth);
  note(truth < 85 ? 'below 85' : truth > 115 ? 'above 115' : '85 to 115', result.overall!, truth);
}

console.log(`${TEST}: ${PEOPLE} simulated people${TIMES > 1 ? `, taken ${TIMES} times` : ''}${asked ? `, ${Math.round((100 * right) / asked)}% of puzzles right` : ''}`);
for (const [key, t] of tallies) {
  const off = 1.96 * Math.sqrt(t.square / t.n);
  console.log(`${key.padEnd(10)} says ±${(t.width / t.n).toFixed(1)}, really ±${off.toFixed(1)}, holds the truth ${Math.round((100 * t.held) / t.n)}%, bias ${(t.bias / t.n).toFixed(1)}`);
}
