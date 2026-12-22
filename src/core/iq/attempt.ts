// One sitting of the IQ test as plain data plus pure steps, so it can be saved after every answer and
// picked up again exactly where it stopped.

import { emptyForm, pickNext, type Form, type FormPart } from './form.ts';
import { decodeKey } from './key.ts';
import { recordSpan, SPAN_ORDER, spanIrt, startSpan, type SpanKind, type SpanState } from './memory.ts';
import { estimateTest, standouts, toDisplay, type Answer, type PartAnswers, type TestEstimate } from './score.ts';
import { PLANS, type TestId } from './plans.ts';
import type { BankItem, IqDisplay, IqPart, ItemType, Response } from './types.ts';

export type AgeBand = 'under16' | '16-24' | '25-39' | '40-59' | '60+';

export const PART_ORDER = PLANS.iq.order;

export interface IqAttempt {
  id: string;
  /** Which test this is. Missing in attempts from before there were several: the IQ test. */
  test?: TestId;
  startedAt: string;
  finishedAt?: string;
  lang: 'en' | 'de';
  age: AgeBand;
  form: Form;
  partOrder: IqPart[];
  current: { part: IqPart; index: number } | null;
  responses: Response[];
  spans: Partial<Record<SpanKind, SpanState>>;
  practiceDone: IqPart[];
  flags: { tabSwitches: number; fastCorrect: number };
  openItem?: { id: string; shownAt: number };
  /** A span round has started and has no answer yet. */
  openSpan?: true;
}

const FAST_MS = 3000;
const GUESS_MS = 2500;
const HARD_B = 1;
const VERY_HARD_B = 2;
const SLOW_KINDS: ItemType[] = ['balance', 'cubeNet', 'fold', 'numberGrid', 'series', 'steps'];
const NONE: ReadonlySet<string> = new Set();

export function startAttempt(bank: BankItem[], lang: 'en' | 'de', age: AgeBand, seen: ReadonlySet<string>, rng: () => number, now: Date, test: TestId = 'iq'): IqAttempt {
  const plan = PLANS[test];
  const a: IqAttempt = {
    id: `iq-${now.getTime().toString(36)}-${Math.floor(rng() * 36 ** 4).toString(36)}`,
    ...(test === 'iq' ? {} : { test }),
    startedAt: now.toISOString(),
    lang,
    age,
    form: emptyForm(bank, lang, plan.counts),
    partOrder: [...plan.order],
    current: { part: plan.order[0], index: 0 },
    responses: [],
    spans: Object.fromEntries(plan.spans.map((kind) => [kind, startSpan(kind)])),
    practiceDone: [],
    flags: { tabSwitches: 0, fastCorrect: 0 }
  };
  return withPuzzle(a, bank, seen);
}

/** Picks the puzzle that is due, if the attempt is at a place without one. */
function withPuzzle(a: IqAttempt, bank: BankItem[], seen: ReadonlySet<string>): IqAttempt {
  if (!a.current || a.current.part === 'memory') return a;
  const part = a.current.part as FormPart;
  const form = a.form.parts[part];
  const type = form.kinds?.[a.current.index];
  if (!type || form.items.length > a.current.index) return a;
  const used = new Set(Object.values(a.form.parts).flatMap((p) => p.items));
  const id = pickNext(bank, { type, part, lang: a.lang, first: a.current.index === 0, seed: a.id }, answersByPart(a, bank), used, seen);
  return { ...a, form: { parts: { ...a.form.parts, [part]: { ...form, items: [...form.items, id] } } } };
}

/** How many puzzles a part has in all. */
export function partLength(a: IqAttempt, part: FormPart): number {
  const { kinds, items } = a.form.parts[part];
  return kinds?.length ?? items.length;
}

export const testOf = (a: IqAttempt): TestId => a.test ?? 'iq';

export function timeLimitMs(item: BankItem): number {
  if (!SLOW_KINDS.includes(item.type) || item.irt.b < HARD_B) return 45_000;
  return item.irt.b >= VERY_HARD_B ? 75_000 : 60_000;
}

/** The puzzle id due now, or null in the memory part and once the test is over. */
export function currentItemId(a: IqAttempt): string | null {
  if (!a.current || a.current.part === 'memory') return null;
  return a.form.parts[a.current.part as FormPart].items[a.current.index] ?? null;
}

/** Which span task is running in the memory part. */
export function currentSpanKind(a: IqAttempt): SpanKind | null {
  if (a.current?.part !== 'memory') return null;
  return SPAN_ORDER.find((kind) => a.spans[kind] && !a.spans[kind].done) ?? null;
}

function nextPart(a: IqAttempt, nowMs: number): IqAttempt {
  const at = a.partOrder.indexOf(a.current!.part);
  const next = a.partOrder[at + 1];
  if (next) return { ...a, current: { part: next, index: 0 } };
  return { ...a, current: null, finishedAt: new Date(nowMs).toISOString() };
}

function advance(a: IqAttempt, nowMs: number): IqAttempt {
  const { part, index } = a.current!;
  if (index + 1 < partLength(a, part as FormPart)) return { ...a, current: { part, index: index + 1 } };
  return nextPart(a, nowMs);
}

export function showItem(a: IqAttempt, itemId: string, nowMs: number): IqAttempt {
  return { ...a, openItem: { id: itemId, shownAt: nowMs } };
}

/** Records the answer to the current puzzle; `choice` null means Skip. */
export function answer(a: IqAttempt, bank: BankItem[], choice: number | null, nowMs: number, timedOut = false, seen = NONE): IqAttempt {
  const id = currentItemId(a);
  if (!id) return a;
  const item = bank.find((i) => i.id === id)!;
  const ms = a.openItem?.id === id ? Math.max(0, nowMs - a.openItem.shownAt) : 0;
  const late = timedOut || ms > timeLimitMs(item);
  const response: Response = { itemId: id, correct: false, ms };
  if (late) response.timedOut = true;
  else if (choice === null) response.skipped = true;
  else response.correct = decodeKey(id, item.key) === choice;
  const flags = { ...a.flags };
  if (response.correct && ms < FAST_MS && item.irt.b >= HARD_B) flags.fastCorrect++;
  const { openItem: _open, ...rest } = a;
  return withPuzzle(advance({ ...rest, responses: [...a.responses, response], flags }, nowMs), bank, seen);
}

/** Notes that a span round is on screen, so closing the app can't buy a fresh one. */
export function showSpan(a: IqAttempt): IqAttempt {
  return { ...a, openSpan: true };
}

/** Records one span trial; when all span tasks are over the test moves on. */
export function answerSpan(a: IqAttempt, bank: BankItem[], shown: number[], reply: number[], nowMs = Date.now(), seen = NONE): IqAttempt {
  const kind = currentSpanKind(a);
  if (!kind) return a;
  const spans = { ...a.spans, [kind]: recordSpan(a.spans[kind]!, shown, reply) };
  const { openSpan: _open, ...rest } = a;
  const next = { ...rest, spans };
  return currentSpanKind(next) ? next : withPuzzle(nextPart(next, nowMs), bank, seen);
}

/** On reopening: a puzzle or span round that was on screen when the app closed counts as missed. */
export function resume(a: IqAttempt, bank: BankItem[], seen = NONE): IqAttempt {
  if (a.openSpan) return answerSpan(a, bank, [0], [], Date.now(), seen);
  const id = currentItemId(a);
  if (!a.openItem || a.openItem.id !== id) {
    const { openItem: _open, ...rest } = a;
    return rest;
  }
  const { openItem: _open, ...rest } = a;
  return withPuzzle(advance({ ...rest, responses: [...a.responses, { itemId: id!, correct: false, ms: 0, skipped: true }] }, Date.now()), bank, seen);
}

export function finishPractice(a: IqAttempt, part: IqPart): IqAttempt {
  return a.practiceDone.includes(part) ? a : { ...a, practiceDone: [...a.practiceDone, part] };
}

export function noteTabSwitch(a: IqAttempt): IqAttempt {
  return { ...a, flags: { ...a.flags, tabSwitches: a.flags.tabSwitches + 1 } };
}

/** Wrong answers given faster than a puzzle can be read. */
const guesses = (a: IqAttempt): number => a.responses.filter((r) => !r.correct && !r.skipped && !r.timedOut && r.ms > 0 && r.ms < GUESS_MS).length;

export function attemptWarning(a: IqAttempt): boolean {
  return a.flags.tabSwitches >= 3 || a.flags.fastCorrect >= 3 || guesses(a) >= Math.max(3, a.responses.length * 0.1);
}

export function partDone(a: IqAttempt, part: IqPart): boolean {
  if (!a.current) return true;
  return a.partOrder.indexOf(part) < a.partOrder.indexOf(a.current.part);
}

function scoredAnswers(a: IqAttempt, bank: BankItem[], part: IqPart): Answer[] {
  if (part === 'memory') {
    return SPAN_ORDER.flatMap((kind) => (a.spans[kind]?.trials ?? []).map((t) => ({ kind, irt: spanIrt(kind, t.length), correct: t.correct })));
  }
  const ids = new Set(a.form.parts[part as FormPart].items);
  const byId = new Map(bank.map((i) => [i.id, i]));
  return a.responses.flatMap((r) => {
    const item = ids.has(r.itemId) ? byId.get(r.itemId) : undefined;
    return item ? [{ kind: item.type, irt: item.irt, correct: r.correct }] : [];
  });
}

const answersByPart = (a: IqAttempt, bank: BankItem[], parts = a.partOrder): PartAnswers =>
  Object.fromEntries(parts.map((p) => [p, scoredAnswers(a, bank, p)]));

export interface TestResult {
  /** Null until every part is done. */
  overall: IqDisplay | null;
  parts: Partial<Record<IqPart, IqDisplay>>;
  stronger: IqPart[];
  weaker: IqPart[];
}

/** The scores of the parts that are done. Under 16 there are none, because the scale is for adults. */
export function testResult(a: IqAttempt, bank: BankItem[]): TestResult {
  const done = a.partOrder.filter((p) => partDone(a, p));
  if (a.age === 'under16' || !done.length) return { overall: null, parts: {}, stronger: [], weaker: [] };
  const est: TestEstimate = estimateTest(answersByPart(a, bank, done));
  return {
    overall: a.finishedAt ? toDisplay(est.overall) : null,
    parts: Object.fromEntries(done.map((p) => [p, toDisplay(est.parts[p]!)])),
    ...(a.finishedAt ? standouts(est) : { stronger: [], weaker: [] })
  };
}

/**
 * How much a kind of puzzle goes up, in SDs, once someone has done it in an earlier test. These are the
 * gains on a second and third test with new puzzles in a review of 122 studies (Scharfen, Peters and
 * Holling, 2018); after the third there is no clear further gain.
 */
const PRACTICE = [0, 0.23, 0.35];

export interface Together {
  result: TestResult & { overall: IqDisplay };
  tests: number;
}

/**
 * One score from every finished test, once the full IQ test is among them. Each puzzle counts the first
 * time it was seen, and what practice adds is taken off. Tests that look unreliable stay out.
 */
export function together(all: IqAttempt[], bank: BankItem[]): Together | null {
  const used = all
    .filter((a) => a.finishedAt && a.age !== 'under16' && !attemptWarning(a))
    .sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!));
  if (used.length < 2 || !used.some((a) => testOf(a) === 'iq')) return null;
  const byId = new Map(bank.map((i) => [i.id, i]));
  const seen = new Set<string>();
  const times = new Map<ItemType, number>();
  const answers: PartAnswers = Object.fromEntries(PLANS.iq.order.map((p) => [p, []]));
  for (const a of used) {
    const gain = (kind: ItemType) => PRACTICE[Math.min(times.get(kind) ?? 0, PRACTICE.length - 1)]!;
    const add = (part: IqPart, x: Answer) => answers[part]!.push({ ...x, irt: { ...x.irt, b: x.irt.b - gain(x.kind) } });
    for (const x of a.partOrder.includes('memory') ? scoredAnswers(a, bank, 'memory') : []) add('memory', x);
    for (const r of a.responses) {
      const item = byId.get(r.itemId);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      add(item.part, { kind: item.type, irt: item.irt, correct: r.correct });
    }
    const kinds = new Set<ItemType>([...a.responses.flatMap((r) => byId.get(r.itemId)?.type ?? []), ...(Object.keys(a.spans) as SpanKind[])]);
    for (const kind of kinds) times.set(kind, (times.get(kind) ?? 0) + 1);
  }
  const est = estimateTest(answers);
  return {
    tests: used.length,
    result: {
      overall: toDisplay(est.overall),
      parts: Object.fromEntries(PLANS.iq.order.map((p) => [p, toDisplay(est.parts[p]!)])),
      ...standouts(est)
    }
  };
}

/** Right answers, and how hard the puzzles were on average. */
export interface Tally {
  right: number;
  total: number;
  level: 'easy' | 'medium' | 'hard';
}

function tally(answers: Answer[]): Tally {
  const mean = answers.reduce((sum, x) => sum + x.irt.b, 0) / Math.max(1, answers.length);
  return { right: answers.filter((x) => x.correct).length, total: answers.length, level: mean < -0.7 ? 'easy' : mean > 0.7 ? 'hard' : 'medium' };
}

export const rawCounts = (a: IqAttempt, bank: BankItem[], part: IqPart): Tally => tally(scoredAnswers(a, bank, part));

/** The same per kind of puzzle, in the order the bank lists them. */
export function typeCounts(a: IqAttempt, bank: BankItem[]): (Tally & { type: ItemType })[] {
  const byId = new Map(bank.map((i) => [i.id, i]));
  const out = new Map<ItemType, Answer[]>();
  for (const r of a.responses) {
    const item = byId.get(r.itemId);
    if (item) out.set(item.type, [...(out.get(item.type) ?? []), { kind: item.type, irt: item.irt, correct: r.correct }]);
  }
  return [...new Set(bank.map((i) => i.type))].filter((type) => out.has(type)).map((type) => ({ type, ...tally(out.get(type)!) }));
}

/** The longest row given back right in each span task (0 when none was). */
export function longestSpans(a: IqAttempt): { kind: SpanKind; longest: number }[] {
  return SPAN_ORDER.filter((kind) => a.spans[kind]).map((kind) => ({
    kind,
    longest: Math.max(0, ...a.spans[kind]!.trials.filter((x) => x.correct).map((x) => x.length))
  }));
}

export function isMain(a: IqAttempt, all: IqAttempt[]): boolean {
  if (!a.finishedAt || a.age === 'under16') return false;
  // Under 16 the test is only practice, so it can't hold the main slot for a later adult attempt.
  const finished = all.filter((x) => testOf(x) === testOf(a) && x.finishedAt && x.age !== 'under16').sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!));
  return finished[0]?.id === a.id;
}

/** A test's main result: the first attempt finished at 16 or older. */
export function mainAttempt(all: IqAttempt[], test: TestId = 'iq'): IqAttempt | undefined {
  return all.find((a) => testOf(a) === test && isMain(a, all));
}

/** The newest attempt at a test not finished yet, for Continue. */
export function unfinishedAttempt(all: IqAttempt[], test: TestId = 'iq'): IqAttempt | undefined {
  return all.filter((a) => testOf(a) === test && !a.finishedAt).sort((x, y) => y.startedAt.localeCompare(x.startedAt))[0];
}

/** Which part the attempt is on, counted from 1, for "part 3 of 5". */
export function partNumber(a: IqAttempt): number {
  return a.current ? a.partOrder.indexOf(a.current.part) + 1 : a.partOrder.length;
}
