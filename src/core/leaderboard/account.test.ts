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

test('in a sync the newer choice wins, but "Not now" elsewhere does not undo joining', () => {
  const declined = { choice: 'declined' as const, at: '2026-12-15T10:00:00Z' };
  assert.deepEqual(mergeAccount(joined, declined), joined);
  assert.deepEqual(mergeAccount(declined, joined), joined);
  const left = { ...declined, left: [joined.id] };
  assert.deepEqual(mergeAccount(joined, left), left);
  assert.deepEqual(mergeAccount(left, joined), left);
  assert.equal(mergeAccount(declined, { ...joined, at: '2026-12-16T00:00:00Z' })?.choice, 'joined');
  assert.equal(mergeAccount(undefined, joined), joined);
});

test('joined on two devices: one account stays, the other is kept to be moved over', () => {
  const phone = { ...joined, at: '2026-12-16T10:00:00Z', id: 'phone1234567', key: 'p'.repeat(43), tag: '7080' };
  const tablet = { ...joined, at: '2026-12-15T10:00:00Z', id: 'tablet123456', key: 't'.repeat(43), tag: '4374' };
  const both = mergeAccount(joined, phone)!;
  assert.equal(both.tag, '7080');
  assert.deepEqual(both.old, [{ id: joined.id, key: joined.key }]);
  assert.deepEqual(mergeAccount(phone, joined), both);
  assert.deepEqual(readAccount(both), both);
  // Whatever the order, all devices end at the same account.
  const all = mergeAccount(both, tablet)!;
  assert.deepEqual(mergeAccount(tablet, both), all);
  assert.deepEqual(mergeAccount(mergeAccount(tablet, joined), phone), all);
  assert.deepEqual(mergeAccount(all, all), all);
  assert.deepEqual(all.old?.map((o) => o.id), [joined.id, tablet.id]);
});

test('leaving and joining again: the account that was left does not come back', () => {
  const again = { ...joined, at: '2026-12-17T10:00:00Z', id: 'again1234567', left: [joined.id] };
  assert.deepEqual(mergeAccount(again, joined), again);
  assert.deepEqual(mergeAccount(joined, again), again);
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
