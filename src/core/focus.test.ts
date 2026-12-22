import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDay, normalizeActivity, withActivity } from './activity.ts';
import { clockText, focusBySubject, leftMs, minutesToKeep, readRun, withFocus, type FocusRun } from './focus.ts';

const MIN = 60_000;
const run: FocusRun = { startedAt: 1_000_000, minutes: 25, kind: 'work' };

test('time left follows the clock, also after the end or when the clock was set back', () => {
  assert.equal(leftMs(run, run.startedAt + 5 * MIN), 20 * MIN);
  assert.equal(leftMs(run, run.startedAt + 99 * MIN), 0);
  assert.equal(leftMs(run, run.startedAt - 99 * MIN), 25 * MIN);
});

test('minutes count up to the length, from ten minutes on, and never for a break', () => {
  assert.equal(minutesToKeep(run, run.startedAt + 9.9 * MIN), 0);
  assert.equal(minutesToKeep(run, run.startedAt + 12.5 * MIN), 12);
  assert.equal(minutesToKeep(run, run.startedAt + 600 * MIN), 25);
  assert.equal(minutesToKeep({ ...run, kind: 'break' }, run.startedAt + 25 * MIN), 0);
});

test('focus minutes add up on a day and survive answers, saving and loading', () => {
  const day = withActivity(withFocus(withFocus(emptyDay('2026-12-22'), 25, { startedAt: 1, subject: 'Mathe' }), 15, { startedAt: 2 }), 'correct');
  assert.equal(day.focus, 40);
  assert.equal(day.xp, 10);
  assert.deepEqual(normalizeActivity(JSON.parse(JSON.stringify(day))), day);
  assert.deepEqual(normalizeActivity(emptyDay('2026-12-22')), emptyDay('2026-12-22'));
});

test('a broken saved run is ignored', () => {
  assert.deepEqual(readRun({ ...run }), run);
  assert.equal(readRun({ ...run, subject: 'Mathe' })?.subject, 'Mathe');
  assert.deepEqual(readRun({ ...run, subject: 7 }), run);
  for (const bad of [null, 3, {}, { ...run, minutes: 0 }, { ...run, minutes: 1e9 }, { ...run, kind: 'x' }, { ...run, startedAt: NaN }]) assert.equal(readRun(bad), null);
});

test('the clock text', () => {
  assert.equal(clockText(24 * MIN + 8_400), '24:09');
  assert.equal(clockText(60 * MIN), '1:00:00');
  assert.equal(clockText(0), '0:00');
});

test('time by subject, however it was written that day', () => {
  const a = withFocus(withFocus(emptyDay('2026-12-21'), 25, { startedAt: 1, subject: 'Mathe' }), 15, { startedAt: 2, subject: 'ET' });
  const b = withFocus(withFocus(emptyDay('2026-12-22'), 45, { startedAt: 3, subject: 'Mathematik' }), 60, { startedAt: 4 });
  assert.deepEqual(focusBySubject([a, undefined, b]).map((s) => [s.key, s.minutes]), [['mathematik', 70], ['et', 15]]);
  assert.deepEqual(focusBySubject([]), []);
});
