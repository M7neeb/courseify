import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEvent, editEvent, eventLines, eventsOn, freeDays, mergeEvents, readEvents, skipDay, studyLines, unskipDay } from './events.ts';
import { dayAfter } from './homework.ts';
import type { CalendarEvent } from './types.ts';

const at = '2026-12-01T10:00:00.000Z';
const event = (id: string, date: string, more: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, date, createdAt: at, changedAt: at, ...more });
/** The days of a stretch that have the entry. */
const days = (e: CalendarEvent, from: string, count: number) => Array.from({ length: count }, (_, i) => dayAfter(from, i)).filter((d) => eventsOn([e], d).length > 0);

test('one day, several days, and whole days before those with a time', () => {
  const trip = event('trip', '2026-12-30', { end: '2027-01-02' });
  assert.deepEqual(days(trip, '2026-12-28', 10), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(eventsOn([trip], '2027-01-01')[0], { event: trip, first: '2026-12-30', last: '2027-01-02' });
  const list = [event('late', '2026-12-30', { start: '18:00' }), event('early', '2026-12-30', { start: '08:30' }), trip];
  assert.deepEqual(eventsOn(list, '2026-12-30').map((x) => x.event.id), ['trip', 'early', 'late']);
  assert.deepEqual(eventsOn(list, '2026-12-29'), []);
});

test('entries that repeat come on the right days, over the clock change too, until their last day', () => {
  assert.deepEqual(days(event('a', '2027-03-22', { repeat: 'week', until: '2027-04-06' }), '2027-03-15', 40), ['2027-03-22', '2027-03-29', '2027-04-05']);
  assert.deepEqual(days(event('a', '2026-12-22', { repeat: '2weeks' }), '2026-12-22', 30), ['2026-12-22', '2027-01-05', '2027-01-19']);
  assert.deepEqual(days(event('a', '2026-12-31', { repeat: 'month' }), '2027-01-01', 120), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(days(event('a', '2024-02-29', { repeat: 'year' }), '2027-01-01', 700), ['2027-02-28', '2028-02-29']);
  // One that lasts longer than a day keeps its length each time.
  assert.deepEqual(days(event('a', '2026-12-26', { end: '2026-12-27', repeat: 'week' }), '2026-12-28', 10), ['2027-01-02', '2027-01-03']);
});

test('one time of an entry can be left out and put back', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  const weekly = event('a', '2026-12-22', { repeat: 'week' });
  const skipped = skipDay([weekly], 'a', '2026-12-29', now);
  assert.deepEqual(days(skipped[0]!, '2026-12-22', 15), ['2026-12-22', '2027-01-05']);
  assert.deepEqual(unskipDay(skipped, 'a', '2026-12-29', now), [{ ...weekly, changedAt: now.toISOString() }]);
  // The first time can go as well.
  assert.deepEqual(days(skipDay([weekly], 'a', '2026-12-22', now)[0]!, '2026-12-22', 8), ['2026-12-29']);
  // A new title keeps the gap, another first day does not.
  assert.deepEqual(editEvent(skipped, 'a', { title: 'b', date: '2026-12-22', repeat: 'week' }, now)[0]!.skip, ['2026-12-29']);
  assert.equal(editEvent(skipped, 'a', { title: 'b', date: '2026-12-23', repeat: 'week' }, now)[0]!.skip, undefined);
});

test('days without studying are found, once and repeating', () => {
  const list = [event('party', '2026-12-24', { end: '2026-12-26', free: true }), event('training', '2026-12-23', { repeat: 'week', free: true }), event('dentist', '2026-12-22')];
  assert.deepEqual([...freeDays(list, '2026-12-22', 9)], ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-30']);
});

test('what makes no sense is left out when saving and reading', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  const [e] = addEvent([], { title: ' Dentist ', date: '2026-12-22', end: '2026-12-20', endTime: '10:00', note: ' ', until: '2027-01-01' }, now);
  assert.deepEqual(e, { title: 'Dentist', date: '2026-12-22', id: e!.id, createdAt: now.toISOString(), changedAt: now.toISOString() });
  assert.equal(addEvent([], { title: 'x', date: '2026-12-22', start: '10:00', endTime: '09:00' }, now)[0]!.endTime, undefined);
  assert.deepEqual(readEvents([null, 1, { id: 'x' }, event('y', 'soon'), event('z', '2026-12-22', { title: ' ' })]), []);
  assert.deepEqual(readEvents([{ ...event('a', '2026-12-22'), repeat: 'daily', start: '25:00', skip: ['2026-12-22'], extra: 1 }]), [event('a', '2026-12-22')]);
  const full = event('a', '2026-12-22', { end: '2026-12-23', start: '10:00', endTime: '09:00', note: 'n', repeat: 'week', until: '2027-02-01', skip: ['2026-12-29'], free: true });
  assert.deepEqual(readEvents([full]), [full]);
});

test('the newer change wins and a deleted entry stays away', () => {
  const newer = event('a', '2026-12-26', { changedAt: '2026-12-05T10:00:00.000Z' });
  assert.deepEqual(mergeEvents([event('a', '2026-12-24')], [newer], {}), [newer]);
  assert.deepEqual(mergeEvents([newer], [], { 'event:a': '2026-12-06T10:00:00.000Z' }), []);
});

test('the calendar file repeats an entry on the same days as the app', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  const lines = (e: CalendarEvent) => eventLines([e], '2026-12-22', now).join('\n');
  const timed = lines(event('a', '2026-12-22', { start: '16:00', endTime: '17:30', repeat: 'week', until: '2027-02-01', skip: ['2026-12-29'], note: 'Hall 2, left' }));
  for (const part of ['DTSTART:20261222T160000', 'DTEND:20261222T173000', 'RRULE:FREQ=WEEKLY;UNTIL=20270201T235959', 'EXDATE:20261229T160000', 'TRIGGER:-PT30M', 'DESCRIPTION:Hall 2\\, left']) assert.ok(timed.includes(part), part);
  const whole = lines(event('a', '2026-12-31', { end: '2027-01-01', repeat: 'month' }));
  for (const part of ['DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270102', 'TRIGGER:-PT7H', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1']) assert.ok(whole.includes(part), part);
  assert.ok(lines(event('a', '2024-02-29', { repeat: 'year' })).includes('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1'));
  // Over: not in the file any more.
  assert.equal(lines(event('a', '2026-12-20')), '');
  assert.equal(lines(event('a', '2026-12-01', { repeat: 'week', until: '2026-12-10' })), '');
});

test('learning goes into the calendar file at its time, with a reminder', () => {
  const lines = studyLines([{ id: 's:t1', day: '2026-12-22', from: '18:00', to: '18:40', title: 'IT, 2 lessons' }], new Date('2026-12-22T12:00:00.000Z'));
  for (const part of ['UID:study-2026-12-22-st1@courseify', 'DTSTART:20261222T180000', 'DTEND:20261222T184000', 'SUMMARY:IT\\, 2 lessons', 'TRIGGER:PT0M']) assert.ok(lines.includes(part), part);
});
