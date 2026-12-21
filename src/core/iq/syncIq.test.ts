import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMain, type IqAttempt } from './attempt.ts';
import { mergeIq, readIq, restoreIq, type IqRecord } from './syncIq.ts';

function attempt(id: string, finishedAt?: string, responses = 0): IqAttempt {
  return {
    id,
    startedAt: '2026-12-20T10:00:00.000Z',
    ...(finishedAt ? { finishedAt } : {}),
    lang: 'en',
    age: '25-39',
    form: { parts: { reasoning: { practice: 'grid-p', items: [] }, numbers: { practice: 'ser-p', items: [] }, spatial: { practice: 'rot-p', items: [] }, words: { practice: 'en-p01', items: [] } } },
    partOrder: ['reasoning', 'numbers', 'spatial', 'memory', 'words'],
    current: finishedAt ? null : { part: 'reasoning', index: responses },
    responses: Array.from({ length: responses }, (_, i) => ({ itemId: `grid-${i}`, correct: true, ms: 1000 })),
    spans: {},
    practiceDone: [],
    flags: { tabSwitches: 0, fastCorrect: 0 }
  };
}

test('finished attempts from both devices are kept and the earliest stays main', () => {
  const local: IqRecord = { attempts: [attempt('b', '2026-12-21T10:00:00.000Z')], seen: ['x'] };
  const remote: IqRecord = { attempts: [attempt('a', '2026-12-20T10:00:00.000Z')], seen: ['y'] };
  const merged = mergeIq(local, remote);
  assert.deepEqual(merged.attempts.map((a) => a.id), ['a', 'b']);
  const main = merged.attempts.find((a) => isMain(a, merged.attempts))!;
  assert.equal(main.id, 'a');
  assert.deepEqual(merged.seen, ['x', 'y']);
});

test('an unfinished attempt stays on the device where it started', () => {
  const local: IqRecord = { attempts: [attempt('mine', undefined, 3)], seen: [] };
  const remote: IqRecord = { attempts: [attempt('theirs', undefined, 5)], seen: [] };
  assert.deepEqual(mergeIq(local, remote).attempts.map((a) => a.id), ['mine']);
});

test('the same attempt finished on one side wins over its unfinished copy', () => {
  const local: IqRecord = { attempts: [attempt('a', undefined, 4)], seen: [] };
  const remote: IqRecord = { attempts: [attempt('a', '2026-12-21T10:00:00.000Z', 55)], seen: [] };
  const merged = mergeIq(local, remote);
  assert.equal(merged.attempts.length, 1);
  assert.ok(merged.attempts[0].finishedAt);
});

test('merging twice changes nothing', () => {
  const local: IqRecord = { attempts: [attempt('b', '2026-12-21T10:00:00.000Z'), attempt('c', undefined, 2)], seen: ['q', 'p'] };
  const remote: IqRecord = { attempts: [attempt('a', '2026-12-20T10:00:00.000Z')], seen: ['r'] };
  const once = mergeIq(local, remote);
  assert.deepEqual(mergeIq(once, remote), once);
});

test('a broken record reads as empty and bad attempts are dropped', () => {
  assert.deepEqual(readIq('nonsense'), { attempts: [], seen: [] });
  assert.deepEqual(readIq(undefined), { attempts: [], seen: [] });
  const r = readIq({ attempts: [attempt('ok', '2026-12-21T10:00:00.000Z'), { id: 5 }, null], seen: ['a', 3] });
  assert.deepEqual(r.attempts.map((a) => a.id), ['ok']);
  assert.deepEqual(r.seen, ['a']);
});

test('restoring a backup without IQ data keeps what the device has', () => {
  const current: IqRecord = { attempts: [attempt('a', '2026-12-20T10:00:00.000Z')], seen: ['x'] };
  assert.deepEqual(restoreIq(current, undefined), current);
  const restored = restoreIq(current, { attempts: [attempt('z', '2026-12-01T10:00:00.000Z')], seen: ['y'] });
  assert.deepEqual(restored.attempts.map((a) => a.id), ['a', 'z']);
});

const speed = (id: string) => ({ id, at: '2026-12-21T10:00:00.000Z', right: 30, wrong: 2 });
const answers = (finishedAt?: string) => ({ startedAt: '2026-12-21T10:00:00.000Z', ...(finishedAt ? { finishedAt } : {}), answers: [3, null] });

test('speed runs and finished questionnaires from both devices are kept, an open one stays put', () => {
  const local: IqRecord = { attempts: [], seen: [], speed: [speed('s2')], personality: [{ id: 'p2', ...answers() }], interests: [{ id: 'i2', ...answers() }] };
  const remote: IqRecord = { attempts: [], seen: [], speed: [speed('s1'), speed('s2')], personality: [{ id: 'p1', ...answers('2026-12-21T11:00:00.000Z') }, { id: 'p3', ...answers() }], interests: [{ id: 'i1', ...answers('2026-12-21T11:00:00.000Z') }, { id: 'i3', ...answers() }] };
  for (const merged of [mergeIq(local, remote), restoreIq(local, remote)]) {
    assert.deepEqual(merged.speed!.map((r) => r.id), ['s1', 's2']);
    assert.deepEqual(merged.personality!.map((r) => r.id), ['p1', 'p2']);
    assert.deepEqual(merged.interests!.map((r) => r.id), ['i1', 'i2']);
  }
  assert.deepEqual(mergeIq({ attempts: [], seen: [] }, remote).speed!.length, 2);
});

test('records without the newer tests read as before, and broken entries are dropped', () => {
  assert.deepEqual(readIq({ attempts: [], seen: [] }), { attempts: [], seen: [] });
  assert.deepEqual(readIq({ attempts: [], seen: [], speed: [{ id: 'x' }, null], personality: 'no', interests: [{ id: 'i' }] }), { attempts: [], seen: [] });
});
