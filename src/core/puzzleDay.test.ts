import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyStreak, dayKey } from './puzzles.ts';

// The daily puzzle turns over at the player's midnight. Run in Berlin, where local and UTC differ.
process.env.TZ = 'Europe/Berlin';

test('the daily puzzle day is the local calendar day', () => {
  // 00:30 in Berlin on 12 December is still 11 December in UTC.
  assert.equal(dayKey(new Date(2026, 11, 12, 0, 30)), '2026-12-12');
  assert.equal(dayKey(new Date(2026, 11, 11, 23, 30)), '2026-12-11');
});

test('the streak counts back over calendar days, across a month end', () => {
  assert.equal(dailyStreak({ '2026-11-30': 'solved', '2026-12-01': 'solved', '2026-12-02': 'solved' }, '2026-12-02'), 3);
  assert.equal(dailyStreak({ '2026-11-30': 'solved', '2026-12-01': 'solved' }, '2026-12-02'), 2);
});
