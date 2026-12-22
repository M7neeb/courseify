import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayChange, schoolChanges } from './schoolChanges.ts';

const D = '2027-01-19';
const l = (start: string, end: string, subject: string, state?: 'cancelled' | 'changed') => ({ day: D, start, end, subject, room: '', ...(state ? { state } : {}) });

test('a first lesson that is off means sleeping longer, a last one going home earlier', () => {
  assert.equal(dayChange(D, [l('07:30', '09:00', 'M'), l('09:20', '10:50', 'E')]), null);
  const c = dayChange(D, [l('07:30', '09:00', 'M', 'cancelled'), l('09:20', '10:50', 'E'), l('11:10', '12:40', 'D', 'cancelled')])!;
  assert.deepEqual([c.starts, c.ends, c.off], [{ now: '09:20', usual: '07:30' }, { now: '10:50', usual: '12:40' }, false]);
  // One in the middle changes neither.
  const middle = dayChange(D, [l('07:30', '09:00', 'M'), l('09:20', '10:50', 'E', 'cancelled'), l('11:10', '12:40', 'D')])!;
  assert.deepEqual([middle.starts, middle.ends, middle.cancelled.length], [undefined, undefined, 1]);
  // Someone else takes the lesson that is off: the day starts as always.
  assert.equal(dayChange(D, [l('07:30', '09:00', 'M', 'cancelled'), l('07:30', '09:00', 'E', 'changed')])!.starts, undefined);
  assert.equal(dayChange(D, [l('07:30', '09:00', 'M', 'cancelled')])!.off, true);
});

test('what is over today is no news any more', () => {
  const lessons = [l('07:30', '09:00', 'M', 'cancelled'), l('09:20', '10:50', 'E'), l('11:10', '12:40', 'D', 'cancelled')];
  const at = (time: string) => schoolChanges([D], () => lessons, D, time)[0];
  assert.equal(at('07:00')!.starts!.now, '09:20');
  assert.deepEqual([at('10:00')!.starts, at('10:00')!.cancelled.map((x) => x.subject)], [undefined, ['D']]);
  assert.equal(at('13:00'), undefined);
  assert.equal(schoolChanges([D], () => lessons, '2027-01-18', '13:00').length, 1);
});
