import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spanStart, subjectKey, subjectsOf, subjectIn } from './subjects.ts';
import { mainSubject } from './subjects.ts';

test('short forms, English names and course numbers are the same subject', () => {
  for (const name of ['Mathematik', 'mathe', ' M ', 'Maths', 'Mathe LK', 'Mathematik GK 2', 'M 1']) assert.equal(subjectKey(name), 'mathematik', name);
  for (const [a, b] of [['Sport', 'Spanisch'], ['Politik', 'Physik'], ['Netzwerke 1', 'Anwendungsentwicklung'], ['Wirtschaft', 'WiSo']] as const) assert.notEqual(subjectKey(a), subjectKey(b));
  assert.notEqual(subjectKey('Lernfeld 1'), subjectKey('Lernfeld 2'));
  assert.equal(subjectKey('  '), '');
});

test('the list has every subject once, in its fullest spelling', () => {
  assert.deepEqual(subjectsOf(['M', 'Mathe', 'Mathematik', 'WiSo', '', 'Anwendungsentwicklung']).map((s) => s.name), ['Anwendungsentwicklung', 'Mathematik', 'WiSo']);
});

test('the school year begins in August, its second half in February', () => {
  assert.deepEqual(['2026-12-22', '2027-01-31', '2027-02-01', '2027-07-31', '2027-08-01'].map((d) => [spanStart('half', d), spanStart('year', d)]), [
    ['2026-08-01', '2026-08-01'], ['2026-08-01', '2026-08-01'], ['2027-02-01', '2026-08-01'], ['2027-02-01', '2026-08-01'], ['2027-08-01', '2027-08-01']
  ]);
  assert.equal(spanStart('all', '2026-12-22'), '');
});

test('the subject a title speaks of', () => {
  const list = subjectsOf(['Mathematik', 'ET', 'Deutsch', 'IT-Systeme']);
  const find = (text: string) => subjectIn(text, list);
  assert.deepEqual(['Klausur Mathe', 'ET FIA24 Müller', 'M LK 12', 'IT-Systeme: Blatt 2', 'Rad et cetera', 'Mathematikerin des Jahres', 'Sport'].map(find), ['Mathematik', 'ET', 'Mathematik', 'IT-Systeme', '', '', '']);
});

test('a longer school name stands for a common subject, but only where that is clear', () => {
  for (const [name, main] of [['Deutsch/Kommunikation', 'deutsch'], ['Politik/Gesellschaftslehre', 'politik'], ['Religionslehre', 'religion'], ['Sport/Gesundheitsförderung', 'sport'], ['M', 'mathematik'], ['Betriebswirtschaftslehre', 'betriebswirtschaftslehre'], ['Lernfeld 5', 'lernfeld 5'], ['', '']] as const) assert.equal(mainSubject(name), main, name);
});
