import { test } from 'node:test';
import assert from 'node:assert/strict';
import { READY } from './readyIndex.ts';
import { drillsForTest, MATERIAL_IDS, readyFor, readySubject, sheetFor } from './testMaterial.ts';
import { readSheet } from './worksheet.ts';

const exam = (subject: string, text: string, ...topics: string[]) => ({ subject, text, topics: topics.map((name, i) => ({ id: String(i), name, hard: 2 as const, known: 0 as const })) });
const decks = (subject: string, text: string, ...topics: string[]) => readyFor(exam(subject, text, ...topics)).map((r) => r.id);

test('every ready-made deck can be found from a test', () => {
  assert.deepEqual([...MATERIAL_IDS].sort(), READY.map((r) => r.id).sort());
});

test('a test finds the decks on its topic', () => {
  assert.deepEqual(decks('Deutsch', 'Stilmittel'), ['devices']);
  assert.deepEqual(decks('Deutsch/Kommunikation', 'Klausur', 'Gedichtanalyse'), ['devices', 'tasks']);
  assert.deepEqual(decks('Englisch', 'Klausur Nr. 2', 'Comment writing', 'Describing charts'), ['linking', 'operators', 'charts']);
  assert.deepEqual(decks('E', 'Climate change'), ['environment']);
  assert.deepEqual(decks('Netzwerke', 'OSI-Modell und Ports'), ['abbreviations', 'ports']);
  assert.deepEqual(decks('Physik', 'Größen und Einheiten'), ['units']);
  assert.deepEqual(decks('ET', 'SI-Einheiten'), ['units']);
  assert.deepEqual(decks('Wirtschaft', 'Kostenrechnung'), ['economy']);
});

test('the same word in another subject brings no deck', () => {
  assert.deepEqual(decks('Mathe', 'Diagramme und Statistik'), []);
  assert.deepEqual(decks('Politik', 'Klimawandel'), []);
  assert.deepEqual(decks('Sport', 'Klausur'), []);
  assert.deepEqual(decks('Datenbanken', 'ER-Modell'), []);
  assert.deepEqual(decks('Englisch', 'Vokabeln Unit 4'), []);
});

test('a subject leads to its decks', () => {
  for (const [subject, shelf] of [['Deutsch/Kommunikation', 'Deutsch'], ['E', 'Englisch'], ['Physik', 'Physik'], ['Wirtschaftslehre', 'Wirtschaft'], ['Netzwerke', 'Informatik'], ['Sport', ''], ['Mathe', '']] as const) assert.equal(readySubject(subject), shelf, subject);
});

test('drills and a worksheet for a test', () => {
  assert.deepEqual(drillsForTest(exam('Deutsch', 'Kommasetzung', 'das und dass')), ['commas', 'wordpairs']);
  assert.deepEqual(drillsForTest(exam('Geschichte', 'Weimarer Republik')), []);
  const sheet = sheetFor(drillsForTest(exam('Physik', 'Bremsweg', 'Reibung')))!;
  const { spec, made } = readSheet(sheet.replace('#/drills/', ''), 'AAAA');
  assert.deepEqual(spec, { shelf: 'physics', drills: ['acceleration', 'force'], level: 2, count: 10, seed: 'AAAA' });
  assert.equal(made, false);
  assert.equal(sheetFor(['dictation']), null);
  assert.equal(sheetFor([]), null);
  // Only one topic fits on a sheet.
  assert.deepEqual(readSheet(sheetFor(['vat', 'ohm'])!.replace('#/drills/', ''), 'AAAA').spec.drills, ['vat']);
});
