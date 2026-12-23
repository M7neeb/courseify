import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quickEntry, usualDay, type QuickEntry } from './quickAdd.ts';
import { subjectsOf } from './subjects.ts';

// A Tuesday.
const today = '2027-01-12';
const subjects = subjectsOf(['Mathematik', 'Elektrotechnik', 'Englisch', 'Deutsch/Kommunikation', 'ET', 'IT', 'Physik']);
const nextLesson = (s: string) => (s === 'Mathematik' ? '2027-01-18' : s === 'Englisch' ? '2027-01-14' : null);
const read = (line: string, now = '') => quickEntry(line, { today, subjects, nextLesson, now });
const is = (line: string, want: Partial<QuickEntry>, now = '') => {
  const got = read(line, now) as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(want)) assert.equal(got[key], value, `${line} → ${key}: ${JSON.stringify(got)}`);
};

test('homework, with the day as people say it', () => {
  is('Mathe S. 43 Nr. 2 und 3 bis Freitag', { kind: 'homework', subject: 'Mathematik', text: 'S. 43 Nr. 2 und 3', day: '2027-01-15' });
  is('bis morgen Protokoll ET fertig machen', { subject: 'ET', text: 'Protokoll fertig machen', day: '2027-01-13' });
  is('Englisch: Vokabeln lernen nächste Stunde', { subject: 'Englisch', text: 'Vokabeln lernen', day: '2027-01-14' });
  is('Aufsatz schreiben bis zum 20.1.', { subject: '', text: 'Aufsatz schreiben', day: '2027-01-20' });
  is('HA Physik Blatt 4', { kind: 'homework', subject: 'Physik', text: 'Blatt 4', day: '' });
  is('maths page 43 by friday', { subject: 'Mathematik', text: 'Page 43', day: '2027-01-15' });
  is('Buch zurückgeben in 3 Tagen', { text: 'Buch zurückgeben', day: '2027-01-15' });
  is('Referat in zwei Wochen', { text: 'Referat', day: '2027-01-26' });
  is('Mappe abgeben bis Fr', { text: 'Mappe abgeben', day: '2027-01-15' });
});

test('the short forms of the school count too', () => {
  const got = quickEntry('WL Kapitel 3 bis Freitag', { today, subjects: subjectsOf(['Wirtschaftslehre']), nextLesson, shorts: new Map([['WL', 'Wirtschaftslehre']]) });
  assert.deepEqual([got.subject, got.text, got.day], ['Wirtschaftslehre', 'Kapitel 3', '2027-01-15']);
});

test('tests, without saying twice that it is one', () => {
  is('Klausur Mathe 25.1. Quadratische Funktionen', { kind: 'test', subject: 'Mathematik', text: 'Quadratische Funktionen', day: '2027-01-25' });
  is('Vokabeltest Englisch Unit 4 am Donnerstag', { kind: 'test', subject: 'Englisch', text: 'Vokabeltest Unit 4', day: '2027-01-14' });
  is('Mathe Arbeit 3. Februar', { kind: 'test', subject: 'Mathematik', text: '', day: '2027-02-03' });
  is('Physik Test über Optik übermorgen', { kind: 'test', subject: 'Physik', text: 'Optik', day: '2027-01-14' });
  is('exam English 14 January', { kind: 'test', subject: 'Englisch', text: '', day: '2027-01-14' });
  is('Prüfung', { kind: 'test', subject: '', text: 'Prüfung' });
});

test('dates with a time', () => {
  is('Zahnarzt Donnerstag 15:30', { kind: 'event', text: 'Zahnarzt', day: '2027-01-14', start: '15:30' });
  is('Training morgen 17-19 Uhr', { kind: 'event', text: 'Training', day: '2027-01-13', start: '17:00', end: '19:00' });
  is('Kino mit Ali Samstag um 20 Uhr', { kind: 'event', text: 'Kino mit Ali', day: '2027-01-16', start: '20:00' });
  is('Geburtstag Oma 3.2.', { kind: 'event', text: 'Geburtstag Oma', day: '2027-02-03' });
  is('dentist tomorrow at 3pm', { kind: 'event', text: 'Dentist', day: '2027-01-13', start: '15:00' });
  // An impossible time is just text.
  is('Raum 25:99', { text: 'Raum 25:99' });
});

test('notes, and the lesson that is on', () => {
  is('Notiz ET: Knotenregel, Summe der Ströme ist 0', { kind: 'note', subject: 'ET', text: 'Knotenregel, Summe der Ströme ist 0' });
  is('Kirchhoff kommt dran', { kind: 'note', subject: 'Elektrotechnik', text: 'Kirchhoff kommt dran' }, 'Elektrotechnik');
  is('S. 43 Nr. 2', { kind: 'homework', subject: 'Mathematik', text: 'S. 43 Nr. 2' }, 'Mathematik');
  is('Zahnarzt morgen 15:30', { kind: 'event', subject: '' }, 'Mathematik');
});

test('ordinary words are not taken for days or subjects', () => {
  is('Do exercise 4 so we can go on', { day: '', text: 'Do exercise 4 so we can go on' });
  is('Kapitel 3.1 lesen', { day: '', text: 'Kapitel 3.1 lesen' });
  is('Version 2.0 testen', { day: '', kind: 'homework' });
  is('Mit Marie lernen', { day: '', text: 'Mit Marie lernen' });
  is('', { kind: 'homework', text: '', day: '' });
});

test('a day that has passed is next year, the same weekday next week', () => {
  is('Referat 5.1.', { day: '2028-01-05' });
  is('Mappe Dienstag', { day: '2027-01-19' });
  is('Referat 5.1.27', { day: '2027-01-05' });
  is('Referat 31.2.', { day: '' });
});

test('without a day homework goes to the next lesson', () => {
  const help = { today, nextLesson };
  assert.equal(usualDay('homework', 'Mathematik', help), '2027-01-18');
  assert.equal(usualDay('homework', '', help), '2027-01-13');
  assert.equal(usualDay('test', 'Mathematik', help), today);
});
