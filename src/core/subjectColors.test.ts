import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignHues, deckSubject, HUES, normalizeSubjectHues, usualHue } from './subjectColors.ts';
import { subjectKey } from './subjects.ts';
import { CATALOG_INFO } from './catalogEntries.ts';
import { mergeSettings } from './settings.ts';

const school = ['Mathe', 'Deutsch', 'Englisch', 'ET', 'Elektrotechnik', 'IT-Systeme', 'Softwareentwicklung', 'Datenbanken', 'Wirtschaft', 'Politik', 'Sport'].map(subjectKey);

test('every subject has a colour of its own while there are enough', () => {
  const list = ['Mathe', 'Deutsch', 'Englisch', 'Elektrotechnik', 'IT-Systeme', 'Softwareentwicklung', 'Datenbanken', 'Wirtschaft', 'Politik', 'Sport', 'Physik', 'Religion'].map(subjectKey);
  assert.equal(new Set(assignHues(list, []).values()).size, 12);
  assert.equal(assignHues([...list, 'töpfern', 'yoga'], []).size, 14);
  assert.equal(assignHues(list, []).get('mathematik'), 255);
});

test('a new common subject changes nobody else', () => {
  const before = assignHues(school, []);
  for (const added of ['betriebssysteme', 'philosophie', 'musik']) {
    const after = assignHues([added, ...school], []);
    for (const [key, hue] of before) if (usualHue(key) === hue) assert.equal(after.get(key), hue, `${added} moved ${key}`);
  }
});

test('courses keep their colour whatever is added, and follow the subject they belong to', () => {
  const keys = [...new Set(CATALOG_INFO.map((c) => subjectKey(c.subject)))];
  const all = assignHues([], keys);
  for (const left of keys) for (const [key, hue] of assignHues([], keys.filter((k) => k !== left))) assert.equal(hue, all.get(key));
  // Not one colour for half of the library.
  for (const hue of HUES) assert.ok([...all.values()].filter((h) => h === hue).length <= 2, String(hue));
  assert.equal(assignHues(['mathematik'], ['mathematik'], { mathematik: 90 }).get('mathematik'), 90);
});

test('the long names of a vocational school have the colours of the subjects they stand for', () => {
  const out = assignHues(['Deutsch/Kommunikation', 'Politik/Gesellschaftslehre', 'Religionslehre', 'Sport/Gesundheitsförderung', 'Mathematik'].map(subjectKey), []);
  assert.deepEqual([...out.values()].sort((a, b) => a - b), ['deutsch', 'politik', 'religion', 'sport', 'mathematik'].map(usualHue).sort((a, b) => a - b));
  assert.equal(out.get('deutsch/kommunikation'), usualHue('deutsch'));
});

test('a short or English name is as strong as the full one', () => {
  for (const name of ['elektrotechnik', 'et', 'electronics']) assert.equal(assignHues(['geschichte', 'spanisch', name], []).get(name), 62, name);
});

test('a colour chosen by hand stays, and the subject that had it takes another', () => {
  const out = assignHues(['mathematik', 'deutsch'], ['chess'], { deutsch: 255, chess: 10 });
  assert.equal(out.get('deutsch'), 255);
  assert.notEqual(out.get('mathematik'), 255);
  assert.equal(out.get('chess'), 10);
});

test('saved colours are checked', () => {
  assert.deepEqual(normalizeSubjectHues({ deutsch: 255, x: 7, y: 'red', '': 10 }), { deutsch: 255 });
  for (const bad of [null, [], 'x', 5]) assert.deepEqual(normalizeSubjectHues(bad), {});
  assert.deepEqual(mergeSettings({ subjectHues: { sport: 145, z: 1 } }).subjectHues, { sport: 145 });
  assert.deepEqual(mergeSettings({}).subjectHues, {});
});

test('a deck has the colour of the subject it names', () => {
  const school = [{ key: 'lernfeld 5', name: 'Lernfeld 5' }];
  for (const [deck, key] of [['Englisch Unit 4', 'englisch'], ['Elektrotechnik: Formeln', 'elektrotechnik'], ['Netzwerke', 'netzwerke'], ['Lernfeld 5 Begriffe', 'lernfeld 5'], ['English: irregular verbs', 'englisch']] as const) assert.equal(subjectKey(deckSubject(deck, school)), key, deck);
  assert.equal(deckSubject('Unit 4', school), 'Unit 4');
});
