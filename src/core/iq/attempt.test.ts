import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  answer,
  answerSpan,
  attemptWarning,
  currentItemId,
  currentSpanKind,
  finishPractice,
  isMain,
  mainAttempt,
  partNumber,
  noteTabSwitch,
  rawCounts,
  resume,
  showItem,
  showSpan,
  startAttempt,
  testResult,
  timeLimitMs,
  unfinishedAttempt,
  type IqAttempt
} from './attempt.ts';
import { loadBank } from './bank.ts';
import { decodeKey } from './key.ts';
import { expectedReply, nextSequence } from './memory.ts';
import { makeRng } from './rng.ts';
import type { IqPart } from './types.ts';

const bank = loadBank();
const byId = new Map(bank.map((i) => [i.id, i]));
const T0 = Date.UTC(2026, 11, 21, 10, 0, 0);
const rightChoice = (id: string) => decodeKey(id, byId.get(id)!.key);

function start(age: IqAttempt['age'] = '25-39', lang: 'en' | 'de' = 'en') {
  return startAttempt(bank, lang, age, new Set(), makeRng(1), new Date(T0));
}

/** Answers every puzzle of the current part (right when `right` says so), 10 s each. */
function doPart(a: IqAttempt, right: (i: number) => boolean, clock = { t: T0 }): IqAttempt {
  const part = a.current!.part;
  if (part === 'memory') {
    const rng = makeRng(2);
    let i = 0;
    while (a.current?.part === 'memory') {
      const kind = currentSpanKind(a)!;
      const shown = nextSequence(a.spans[kind]!, rng);
      a = answerSpan(a, bank, shown, right(i++) ? expectedReply(kind, shown) : shown.map((v) => v + 20));
    }
    return a;
  }
  let i = 0;
  while (a.current?.part === part) {
    const id = currentItemId(a)!;
    a = showItem(a, id, clock.t);
    clock.t += 10_000;
    const ok = right(i++);
    a = answer(a, bank, ok ? rightChoice(id) : (rightChoice(id) + 1) % byId.get(id)!.options.length, clock.t);
  }
  return a;
}

function finishAll(a: IqAttempt, right: (i: number) => boolean = () => true): IqAttempt {
  while (a.current) a = doPart(a, right);
  return a;
}

test('parts come in the order reasoning, numbers, spatial, memory, words', () => {
  let a = start();
  const order: IqPart[] = [];
  while (a.current) {
    order.push(a.current.part);
    a = doPart(a, () => true);
  }
  assert.deepEqual(order, ['reasoning', 'numbers', 'spatial', 'memory', 'words']);
  assert.ok(a.finishedAt);
  assert.equal(a.current, null);
});

test('skip and running out of time both count as wrong', () => {
  let a = start();
  const first = currentItemId(a)!;
  a = showItem(a, first, T0);
  a = answer(a, bank, null, T0 + 5_000);
  assert.deepEqual({ correct: a.responses[0].correct, skipped: a.responses[0].skipped }, { correct: false, skipped: true });
  const second = currentItemId(a)!;
  a = showItem(a, second, T0 + 6_000);
  a = answer(a, bank, rightChoice(second), T0 + 6_000 + timeLimitMs(byId.get(second)!) + 1);
  assert.equal(a.responses[1].correct, false);
  assert.equal(a.responses[1].timedOut, true);
});

test('the time limit is 45 s, or 60 to 75 s for hard puzzles that take working out', () => {
  const easy = bank.find((i) => i.type === 'grid')!;
  assert.equal(timeLimitMs(easy), 45_000);
  const hardBalance = bank.find((i) => i.type === 'balance' && i.irt.b >= 1 && i.irt.b < 2)!;
  assert.equal(timeLimitMs(hardBalance), 60_000);
  assert.equal(timeLimitMs(bank.find((i) => i.type === 'balance' && i.irt.b >= 2)!), 75_000);
  const easyBalance = bank.find((i) => i.type === 'balance' && i.irt.b < 1)!;
  assert.equal(timeLimitMs(easyBalance), 45_000);
});

test('a puzzle left open when the app closed counts as skipped on return', () => {
  let a = start();
  const first = currentItemId(a)!;
  a = showItem(a, first, T0);
  a = JSON.parse(JSON.stringify(a));
  a = resume(a, bank);
  assert.equal(a.responses.length, 1);
  assert.equal(a.responses[0].itemId, first);
  assert.equal(a.responses[0].skipped, true);
  assert.notEqual(currentItemId(a), first);
  assert.equal(resume(a, bank).responses.length, 1);
});

test('a span round that was on screen when the app closed counts as missed, once', () => {
  let a = start();
  for (let k = 0; k < 3; k++) a = doPart(a, () => true);
  assert.equal(a.current!.part, 'memory');
  // Between two rounds nothing is on screen, so nothing is lost.
  assert.equal(resume(a, bank).spans.digitForward!.trials.length, 0);
  a = JSON.parse(JSON.stringify(showSpan(a)));
  a = resume(a, bank);
  assert.deepEqual(a.spans.digitForward!.trials, [{ length: 4, correct: false }]);
  assert.equal(resume(a, bank).spans.digitForward!.trials.length, 1);
  // An answered round is closed again.
  a = answerSpan(showSpan(a), bank, [1, 2, 3, 4], [1, 2, 3, 4], T0);
  assert.equal(resume(a, bank).spans.digitForward!.trials.length, 2);
});

test('part results appear when a part is done, the overall one only at the end', () => {
  let a = start();
  a = showItem(a, currentItemId(a)!, T0);
  a = answer(a, bank, 0, T0 + 1000);
  assert.equal(testResult(a, bank).parts.reasoning, undefined);
  a = doPart(a, () => true);
  assert.ok(testResult(a, bank).parts.reasoning);
  for (let k = 0; k < 3; k++) a = doPart(a, () => true);
  assert.equal(a.current!.part, 'words');
  assert.equal(testResult(a, bank).overall, null);
  a = doPart(a, () => true);
  assert.ok(testResult(a, bank).overall);
});

test('more right answers give a higher IQ', () => {
  const strong = finishAll(start(), () => true);
  const weak = finishAll(start(), (i) => i % 3 === 0);
  assert.ok(testResult(strong, bank).overall!.iq > testResult(weak, bank).overall!.iq);
  assert.ok(testResult(strong, bank).parts.memory!.iq > testResult(weak, bank).parts.memory!.iq);
});

test('under 16 there is no IQ, only right answers per part', () => {
  const a = finishAll(start('under16'), (i) => i % 2 === 0);
  assert.equal(testResult(a, bank).overall, null);
  assert.equal(testResult(a, bank).parts.reasoning, undefined);
  const counts = rawCounts(a, bank, 'reasoning');
  assert.equal(counts.total, 15);
  assert.equal(counts.right, 8);
});

test('practice puzzles never reach the score', () => {
  let a = start();
  a = finishPractice(a, 'reasoning');
  assert.deepEqual(a.practiceDone, ['reasoning']);
  const practiceIds = new Set(bank.filter((i) => i.practice).map((i) => i.id));
  a = finishAll(a);
  assert.ok(a.responses.every((r) => !practiceIds.has(r.itemId)));
});

test('word puzzles stay in the language the attempt started with', () => {
  const a = start('25-39', 'de');
  const done = finishAll(a);
  assert.equal(done.form.parts.words.items.length, 15);
  for (const id of done.form.parts.words.items) assert.equal(byId.get(id)!.lang, 'de');
  assert.ok(testResult(done, bank).parts.words);
});

test('a saved and reloaded attempt gives the same results', () => {
  const a = finishAll(start(), (i) => i % 2 === 0);
  const copy: IqAttempt = JSON.parse(JSON.stringify(a));
  assert.deepEqual(testResult(copy, bank).overall, testResult(a, bank).overall);
  assert.deepEqual(testResult(copy, bank).parts.spatial, testResult(a, bank).parts.spatial);
});

test('the earliest finished attempt is the main one', () => {
  const first = finishAll(startAttempt(bank, 'en', '25-39', new Set(), makeRng(1), new Date(T0)));
  const second = { ...finishAll(startAttempt(bank, 'en', '25-39', new Set(), makeRng(2), new Date(T0 + 86_400_000))), finishedAt: new Date(T0 + 90_000_000).toISOString() };
  const open = startAttempt(bank, 'en', '25-39', new Set(), makeRng(3), new Date(T0 - 1000));
  const all = [second, open, first];
  assert.equal(isMain(first, all), true);
  assert.equal(isMain(second, all), false);
  assert.equal(isMain(open, all), false);
});

test('an under-16 attempt is practice and never takes the main result', () => {
  const young = finishAll(startAttempt(bank, 'en', 'under16', new Set(), makeRng(1), new Date(T0)));
  const adult = { ...finishAll(startAttempt(bank, 'en', '25-39', new Set(), makeRng(2), new Date(T0))), finishedAt: new Date(T0 + 90_000_000).toISOString() };
  assert.equal(isMain(young, [young]), false);
  assert.equal(mainAttempt([young]), undefined);
  assert.equal(mainAttempt([young, adult])?.id, adult.id);
});

test('many tab switches or very fast hard answers add a warning', () => {
  let a = start();
  assert.equal(attemptWarning(a), false);
  for (let k = 0; k < 3; k++) a = noteTabSwitch(a);
  assert.equal(attemptWarning(a), true);
  let b = start();
  // Right every time, and in one second: the puzzles soon get hard.
  while (b.current!.part === 'reasoning') {
    const id = currentItemId(b)!;
    b = showItem(b, id, T0);
    b = answer(b, bank, rightChoice(id), T0 + 1000);
  }
  assert.ok(b.flags.fastCorrect >= 3);
  assert.equal(attemptWarning(b), true);
});

test('many wrong answers faster than anyone can read bring the warning, skips do not', () => {
  const hurry = (skip: boolean) => {
    let a = start();
    while (a.current!.part === 'reasoning') {
      const id = currentItemId(a)!;
      a = answer(showItem(a, id, T0), bank, skip ? null : (rightChoice(id) + 1) % 4, T0 + 900);
    }
    return attemptWarning(a);
  };
  assert.equal(hurry(false), true);
  assert.equal(hurry(true), false);
});

test('the hub finds the main result and the attempt still open', () => {
  assert.equal(mainAttempt([]), undefined);
  assert.equal(unfinishedAttempt([]), undefined);
  const first = finishAll(startAttempt(bank, 'en', '25-39', new Set(), makeRng(1), new Date(T0)));
  const second = { ...finishAll(startAttempt(bank, 'en', '25-39', new Set(), makeRng(2), new Date(T0))), finishedAt: new Date(T0 + 90_000_000).toISOString() };
  const old = startAttempt(bank, 'en', '25-39', new Set(), makeRng(3), new Date(T0 - 1000));
  const open = startAttempt(bank, 'en', '25-39', new Set(), makeRng(4), new Date(T0 + 5000));
  assert.equal(mainAttempt([second, open, first])?.id, first.id);
  // With two left open, Continue picks the newest.
  assert.equal(unfinishedAttempt([old, second, open])?.id, open.id);
  assert.equal(unfinishedAttempt([first, second]), undefined);
});

test('the part number counts from 1 and stays on the last part once every part is done', () => {
  const a = start();
  assert.equal(partNumber(a), 1);
  assert.equal(partNumber({ ...a, current: { part: 'spatial', index: 0 } }), 3);
  assert.equal(partNumber({ ...a, current: null }), 5);
});
