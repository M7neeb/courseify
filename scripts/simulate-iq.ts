// How precise is a test? Simulated people with a known ability take a full form: each puzzle is
// answered right with the chance the scoring model gives, span rounds run with the real stop rule,
// and everything is scored with the app's own functions. Prints, per true IQ, the average width of
// the 95% range, the bias (average estimate minus the truth) and how often the range held the truth.
//
//   node --no-warnings scripts/simulate-iq.ts [people per level] [iq | short | figures | spatial | memory]

import { loadBank } from '../src/core/iq/bank.ts';
import { pickForm, type FormPart } from '../src/core/iq/form.ts';
import { expectedReply, recordSpan, spanIrt, startSpan, type SpanKind } from '../src/core/iq/memory.ts';
import { PLANS, type TestId } from '../src/core/iq/plans.ts';
import { makeRng } from '../src/core/iq/rng.ts';
import { estimateAbility, pCorrect } from '../src/core/iq/score.ts';
import type { IqPart, IrtParams } from '../src/core/iq/types.ts';

const PEOPLE = Number(process.argv[2] ?? 2000);
const THETAS = [-3, -2, -1, 0, 1, 2, 3];
const PLAN = PLANS[(process.argv[3] ?? 'iq') as TestId];
const PARTS: IqPart[] = PLAN.order;

const bank = loadBank();
const byId = new Map(bank.map((i) => [i.id, i]));
const rng = makeRng(20261221);

type Answer = { irt: IrtParams; correct: boolean };

function spanAnswers(kind: SpanKind, theta: number): Answer[] {
  let state = startSpan(kind);
  while (!state.done) {
    const shown = Array.from({ length: state.length }, (_, i) => i);
    const right = rng() < pCorrect(theta, spanIrt(kind, state.length));
    state = recordSpan(state, shown, right ? expectedReply(kind, shown) : []);
  }
  return state.trials.map((t) => ({ irt: spanIrt(kind, t.length), correct: t.correct }));
}

interface Tally {
  width: number;
  error: number;
  covered: number;
}
const blank = (): Tally => ({ width: 0, error: 0, covered: 0 });

const rows: string[] = [];
for (const theta of THETAS) {
  const trueIq = 100 + 15 * theta;
  const tally: Record<string, Tally> = Object.fromEntries([...PARTS, 'overall'].map((k) => [k, blank()]));
  for (let n = 0; n < PEOPLE; n++) {
    const form = pickForm(bank, 'en', new Set(), rng, PLAN.counts);
    const answers: Record<IqPart, Answer[]> = { reasoning: [], numbers: [], spatial: [], memory: [], words: [] };
    for (const part of PARTS) {
      if (part === 'memory') {
        answers.memory = PLAN.spans.flatMap((kind) => spanAnswers(kind, theta));
        continue;
      }
      answers[part] = form.parts[part as FormPart].items.map((id) => {
        const irt = byId.get(id)!.irt;
        return { irt, correct: rng() < pCorrect(theta, irt) };
      });
    }
    const score = (key: string, list: Answer[]) => {
      const est = estimateAbility(list);
      const margin = 1.96 * 15 * est.se;
      const iq = 100 + 15 * est.theta;
      tally[key].width += margin;
      tally[key].error += iq - trueIq;
      if (Math.abs(iq - trueIq) <= margin) tally[key].covered++;
    };
    for (const part of PARTS) score(part, answers[part]);
    score('overall', PARTS.flatMap((p) => answers[p]));
  }
  const cell = (k: string) => {
    const t = tally[k];
    return `±${(t.width / PEOPLE).toFixed(1)} (${(t.error / PEOPLE >= 0 ? '+' : '') + (t.error / PEOPLE).toFixed(1)}, ${Math.round((100 * t.covered) / PEOPLE)}%)`;
  };
  rows.push(`IQ ${String(trueIq).padStart(3)} | ${[...PARTS, 'overall'].map((k) => cell(k).padEnd(20)).join('| ')}`);
}

console.log(`${PEOPLE} simulated people per level. Each cell: 95% range ±points (bias, share of ranges holding the true IQ)`);
console.log(`true   | ${[...PARTS, 'overall'].map((k) => k.padEnd(20)).join('| ')}`);
for (const row of rows) console.log(row);
