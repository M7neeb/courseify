import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handIns } from './handIns.ts';
import type { Task } from '../types.ts';
import type { SchoolTask } from './types.ts';

const one = (id: string, due: string, more: Partial<SchoolTask> = {}): SchoolTask => ({ id, kind: 'homework', subject: 'ET', text: id, due, link: `https://m/${id}`, ...more });

test('what is due and what was missed, without what is done here or there', () => {
  const tasks = [one('b', '2027-01-20'), one('a', '2027-01-12'), one('sent', '2027-01-13', { done: true }), one('ticked', '2027-01-14'), one('old', '2026-12-20'), one('older', '2026-12-18'), one('settled', '2026-12-19'), one('noLink', '2027-01-15', { link: undefined }), one('exam', '2027-01-16', { kind: 'test' })];
  const mine = [{ id: 'ticked', done: 'x' }, { id: 'b' }] as unknown as Task[];
  const { open, late } = handIns(tasks, mine, '2027-01-12', ['settled']);
  assert.deepEqual([open.map((x) => x.id), late.map((x) => x.id)], [['a', 'b'], ['old', 'older']]);
});
