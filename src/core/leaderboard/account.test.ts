import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepAccount, mergeAccount, newKey, readAccount } from './account.ts';

const joined = { choice: 'joined', at: '2026-12-14T10:00:00Z', id: 'abc123def456', key: 'k'.repeat(43), name: 'Muneeb', tag: '4821' } as const;

test('a saved account is read back, and broken ones are dropped', () => {
  assert.deepEqual(readAccount(joined), joined);
  assert.deepEqual(readAccount({ choice: 'declined', at: '2026-12-14T10:00:00Z', id: 'x' }), { choice: 'declined', at: '2026-12-14T10:00:00Z' });
  assert.equal(readAccount({ ...joined, key: 'short' }), undefined);
  assert.equal(readAccount({ ...joined, at: 'yesterday' }), undefined);
  assert.equal(readAccount(null), undefined);
  assert.equal(readAccount({ ...joined, hidden: true })?.hidden, true);
});

test('in a sync the newer choice wins', () => {
  const declined = { choice: 'declined' as const, at: '2026-12-15T10:00:00Z' };
  assert.equal(mergeAccount(joined, declined), declined);
  assert.equal(mergeAccount(declined, { ...joined, at: '2026-12-16T00:00:00Z' })?.choice, 'joined');
  assert.equal(mergeAccount(undefined, joined), joined);
});

test('keys are long, random and fit what the server accepts', () => {
  const a = newKey();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, newKey());
});

test('restoring an old backup keeps the newer leaderboard choice', () => {
  const restored = keepAccount({ endgames: {} } as { endgames: object; leaderboard?: typeof joined }, { leaderboard: joined });
  assert.deepEqual(restored.leaderboard, joined);
  const newer = { ...joined, at: '2026-12-20T00:00:00Z', tag: '1111' };
  assert.equal(keepAccount({ leaderboard: newer }, { leaderboard: joined }).leaderboard?.tag, '1111');
  assert.equal('leaderboard' in keepAccount({}, undefined), false);
});
