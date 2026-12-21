// One sitting of the IQ test as plain data plus pure steps, so it can be saved after every answer and
// picked up again exactly where it stopped.

import { pickForm, type Form, type FormPart } from './form.ts';
import { decodeKey } from './key.ts';
import { recordSpan, SPAN_ORDER, spanIrt, startSpan, type SpanKind, type SpanState } from './memory.ts';
import { estimateAbility, toDisplay } from './score.ts';
import { PLANS, type TestId } from './plans.ts';
import type { BankItem, IqDisplay, IqPart, IrtParams, ItemType, Response } from './types.ts';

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
const HARD_B = 1;

export function startAttempt(bank: BankItem[], lang: 'en' | 'de', age: AgeBand, seen: Set<string>, rng: () => number, now: Date, test: TestId = 'iq'): IqAttempt {
  const plan = PLANS[test];
  return {
    id: `iq-${now.getTime().toString(36)}-${Math.floor(rng() * 36 ** 4).toString(36)}`,
    ...(test === 'iq' ? {} : { test }),
    startedAt: now.toISOString(),
    lang,
    age,
    form: pickForm(bank, lang, seen, rng, plan.counts),
    partOrder: [...plan.order],
    current: { part: plan.order[0], index: 0 },
    responses: [],
    spans: Object.fromEntries(plan.spans.map((kind) => [kind, startSpan(kind)])),
    practiceDone: [],
    flags: { tabSwitches: 0, fastCorrect: 0 }
  };
}

export const testOf = (a: IqAttempt): TestId => a.test ?? 'iq';

export function timeLimitMs(item: BankItem): number {
  return (item.type === 'balance' || item.type === 'cubeNet' || item.type === 'fold') && item.irt.b >= HARD_B ? 60_000 : 45_000;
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
  const items = a.form.parts[part as FormPart].items;
  if (index + 1 < items.length) return { ...a, current: { part, index: index + 1 } };
  return nextPart(a, nowMs);
}

export function showItem(a: IqAttempt, itemId: string, nowMs: number): IqAttempt {
  return { ...a, openItem: { id: itemId, shownAt: nowMs } };
}

/** Records the answer to the current puzzle; `choice` null means Skip. */
export function answer(a: IqAttempt, bank: BankItem[], choice: number | null, nowMs: number, timedOut = false): IqAttempt {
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
  return advance({ ...rest, responses: [...a.responses, response], flags }, nowMs);
}

/** Notes that a span round is on screen, so closing the app can't buy a fresh one. */
export function showSpan(a: IqAttempt): IqAttempt {
  return { ...a, openSpan: true };
}

/** Records one span trial; when all span tasks are over the test moves on. */
export function answerSpan(a: IqAttempt, shown: number[], reply: number[], nowMs = Date.now()): IqAttempt {
  const kind = currentSpanKind(a);
  if (!kind) return a;
  const spans = { ...a.spans, [kind]: recordSpan(a.spans[kind]!, shown, reply) };
  const { openSpan: _open, ...rest } = a;
  const next = { ...rest, spans };
  return currentSpanKind(next) ? next : nextPart(next, nowMs);
}

/** On reopening: a puzzle or span round that was on screen when the app closed counts as missed. */
export function resume(a: IqAttempt): IqAttempt {
  if (a.openSpan) return answerSpan(a, [0], []);
  const id = currentItemId(a);
  if (!a.openItem || a.openItem.id !== id) {
    const { openItem: _open, ...rest } = a;
    return rest;
  }
  const { openItem: _open, ...rest } = a;
  return advance({ ...rest, responses: [...a.responses, { itemId: id!, correct: false, ms: 0, skipped: true }] }, Date.now());
}

export function finishPractice(a: IqAttempt, part: IqPart): IqAttempt {
  return a.practiceDone.includes(part) ? a : { ...a, practiceDone: [...a.practiceDone, part] };
}

export function noteTabSwitch(a: IqAttempt): IqAttempt {
  return { ...a, flags: { ...a.flags, tabSwitches: a.flags.tabSwitches + 1 } };
}

export function attemptWarning(a: IqAttempt): boolean {
  return a.flags.tabSwitches >= 3 || a.flags.fastCorrect >= 3;
}

export function partDone(a: IqAttempt, part: IqPart): boolean {
  if (!a.current) return true;
  return a.partOrder.indexOf(part) < a.partOrder.indexOf(a.current.part);
}

function scoredAnswers(a: IqAttempt, bank: BankItem[], part: IqPart): { irt: IrtParams; correct: boolean }[] {
  if (part === 'memory') {
    return SPAN_ORDER.flatMap((kind) => (a.spans[kind]?.trials ?? []).map((t) => ({ irt: spanIrt(kind, t.length), correct: t.correct })));
  }
  const ids = new Set(a.form.parts[part as FormPart].items);
  const byId = new Map(bank.map((i) => [i.id, i]));
  return a.responses.filter((r) => ids.has(r.itemId) && byId.has(r.itemId)).map((r) => ({ irt: byId.get(r.itemId)!.irt, correct: r.correct }));
}

export function partResult(a: IqAttempt, bank: BankItem[], part: IqPart): IqDisplay | null {
  if (a.age === 'under16' || !partDone(a, part)) return null;
  return toDisplay(estimateAbility(scoredAnswers(a, bank, part)));
}

export function overallResult(a: IqAttempt, bank: BankItem[]): IqDisplay | null {
  if (a.age === 'under16' || !a.finishedAt) return null;
  return toDisplay(estimateAbility(a.partOrder.flatMap((p) => scoredAnswers(a, bank, p))));
}

export function rawCounts(a: IqAttempt, bank: BankItem[], part: IqPart): { right: number; total: number } {
  const answers = scoredAnswers(a, bank, part);
  return { right: answers.filter((x) => x.correct).length, total: answers.length };
}

/** Right answers per kind of puzzle, in the order the bank lists them. */
export function typeCounts(a: IqAttempt, bank: BankItem[]): { type: ItemType; right: number; total: number }[] {
  const byId = new Map(bank.map((i) => [i.id, i]));
  const out = new Map<ItemType, { right: number; total: number }>();
  for (const r of a.responses) {
    const type = byId.get(r.itemId)?.type;
    if (!type) continue;
    const row = out.get(type) ?? { right: 0, total: 0 };
    out.set(type, { right: row.right + (r.correct ? 1 : 0), total: row.total + 1 });
  }
  return [...new Set(bank.map((i) => i.type))].filter((type) => out.has(type)).map((type) => ({ type, ...out.get(type)! }));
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
