import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notIn, pastedTopics, saidIn, sameTopic, sectionTopic, testScope, topicOf, type ScopeInput } from './examScope.ts';
import type { NotePage, SubjectNote, Task } from './types.ts';

const at = '2027-01-01T10:00:00.000Z';
const task = (id: string, kind: Task['kind'], text: string, due: string, more: Partial<Task> = {}): Task => ({ id, kind, subject: 'Elektrotechnik', text, due, createdAt: at, changedAt: at, ...more });
const note = (text: string, more: Partial<SubjectNote> = {}): SubjectNote => ({ id: text, subject: 'Elektrotechnik', text, date: '2027-01-08', createdAt: at, changedAt: at, ...more });
const exam = task('t', 'test', 'Klausur', '2027-01-15');
const scope = (more: Partial<ScopeInput> = {}) => testScope({ test: exam, tasks: [], notes: [], news: [], rooms: [], lessons: [], pages: [], sheets: [], courses: [], ...more });
const file = (name: string, section?: string) => ({ name, kind: 'file' as const, link: `https://moodle.example/${encodeURIComponent(name)}`, ...(section ? { section } : {}) });
const names = (s: ReturnType<typeof scope>, sure?: string) => s.topics.filter((x) => !sure || x.sure === sure).map((x) => x.name);

test('a file name or a homework becomes the topic it is about', () => {
  for (const [from, to] of [
    ['AB_03_Kondensator.pdf', 'Kondensator'],
    ['Arbeitsblatt Reihenschaltung fertig machen', 'Reihenschaltung'],
    ['Buch S. 45 Nr. 3a-c Kirchhoffsche Regeln', 'Kirchhoffsche Regeln'],
    ['Protokoll zur Spannungsteilung', 'Spannungsteilung'],
    ['Übung 4: IPv4 Subnetting', 'IPv4 Subnetting'],
    ['OSI', 'OSI'],
    ['2027-01-08 Lösungen Drehstrom', 'Drehstrom'],
    ['ohmsches Gesetz', 'Ohmsches Gesetz']
  ] as const) assert.equal(topicOf(from), to, from);
  for (const nothing of ['S. 45 Nr. 3', 'Übungsblatt 7', 'AB 3.docx', 'Lösungen', 'Aufgabe 2b', '12.01.2027', '', 'Lies das bitte bis zur nächsten Stunde und überlege dir was dazu']) assert.equal(topicOf(nothing), null, nothing);
  assert.equal(sectionTopic('Thema 3: Kondensatoren und Spulen'), 'Kondensatoren und Spulen');
  for (const plain of ['Allgemeines', 'Thema 4', 'Woche 12', '10. November - 16. November', undefined]) assert.equal(sectionTopic(plain), null, String(plain));
});

test('what a teacher says about a test is read, what to bring is not', () => {
  assert.deepEqual(saidIn('In der Klausur am 15.1. kommen Kondensatoren, Spulen und der Schwingkreis dran.'), ['Kondensatoren', 'Spulen', 'Schwingkreis']);
  assert.deepEqual(saidIn('Themen: Ohmsches Gesetz, Kirchhoff. Bitte Taschenrechner mitbringen.'), ['Ohmsches Gesetz', 'Kirchhoff']);
  assert.deepEqual(saidIn('The exam is about percentages and interest.'), ['Percentages', 'Interest']);
  assert.deepEqual(saidIn('Morgen bitte Taschenrechner und Formelsammlung mitbringen'), []);
  assert.deepEqual(saidIn('Die Klausur findet in Raum 204 statt.'), []);
  assert.deepEqual(saidIn('Kirchhoff kommt sicher dran, sagt Herr Kaya. Knotenregel: Summe der Ströme ist 0.'), ['Kirchhoff']);
  assert.deepEqual(saidIn('Herr Kaya hat gesagt, dass Kirchhoff und Leistung drankommen'), ['Kirchhoff', 'Leistung']);
  assert.deepEqual(saidIn('Kirchhoff kommt dran, Drehstrom nicht.'), ['Kirchhoff']);
  assert.deepEqual(notIn('Kirchhoff kommt dran, Drehstrom nicht.'), ['Drehstrom']);
  assert.deepEqual(notIn('Drehstrom kommt nicht dran. Kondensatoren schon.'), ['Drehstrom']);
  assert.deepEqual(notIn('Taschenrechner nicht vergessen'), []);
});

test('the ways people really write it', () => {
  for (const [text, said] of [
    ['Klausur nächste Woche: Subnetting, OSI-Modell und VLAN', ['Subnetting', 'OSI-Modell', 'VLAN']],
    ['KA am 15.1.: Quadratische Funktionen, pq-Formel', ['Quadratische Funktionen', 'Pq-Formel']],
    ['Die Klassenarbeit geht über Kapitel 3 und 4', ['Kapitel 3', 'Kapitel 4']],
    ['In der Arbeit kommt eine Erörterung dran.', ['Erörterung']],
    ['Lernt bitte die Vokabeln Unit 4 und die if-clauses', ['Vokabeln Unit 4', 'If-clauses']],
    ['Wir schreiben am 15.1. eine Klausur über elektrische Felder.', ['Elektrische Felder']],
    ['Unit 5 will be on the test', ['Unit 5']],
    ['Klausurthemen: BGB AT, Kaufvertrag', ['BGB AT', 'Kaufvertrag']],
    ['Thema ist Marketing-Mix', ['Marketing-Mix']],
    ['Kommt dran: Kirchhoff, Ohm', ['Kirchhoff', 'Ohm']],
    ['Themen: Ableitung, Extremstellen. Hilfsmittel: Taschenrechner', ['Ableitung', 'Extremstellen']],
    ['Keine Klausur am Freitag', []],
    ['Der Test wird verschoben auf Montag', []],
    ['Die Klausur ist am Dienstag', []]
  ] as const) assert.deepEqual(saidIn(text), said, text);
  assert.deepEqual(notIn('Nur Spulen, keine Kondensatoren'), ['Kondensatoren']);
  assert.deepEqual(notIn('Alles außer Drehstrom'), ['Drehstrom']);
  for (const [from, to] of [['Vokabeln Unit 4', 'Vokabeln Unit 4'], ['LF3 Netzwerke', 'Netzwerke'], ['Referat vorbereiten', null], ['Hausaufgaben bis Montag', null], ['Einführung in SQL', 'Einführung in SQL'], ['IPv6', 'IPv6']] as const) assert.equal(topicOf(from), to, from);
  for (const [from, to] of [['Lernfeld 3: Clients einbinden', 'Clients einbinden'], ['Unit 4', 'Unit 4'], ['Kapitel 2 – Kaufvertrag', 'Kaufvertrag'], ['1. Halbjahr', null], ['Klausurvorbereitung', null], ['1.2 Widerstand', 'Widerstand']] as const) assert.equal(sectionTopic(from), to, from);
  assert.ok(!sameTopic('Unit 4', 'Unit 5') && sameTopic('Unit 4', 'Unit 4: Global warming'));
});

test('a pasted list is taken line by line', () => {
  assert.deepEqual(pastedTopics('Themen:\n- Ohmsches Gesetz\n- Reihen- und Parallelschaltung\n3) Leistung, elektrisch'), ['Ohmsches Gesetz', 'Reihen- und Parallelschaltung', 'Leistung, elektrisch']);
  assert.deepEqual(pastedTopics('Ohm, Kirchhoff und Leistung'), ['Ohm', 'Kirchhoff', 'Leistung']);
  assert.deepEqual(pastedTopics('  \n '), []);
});

test('the same topic under two names is one, a different one is not', () => {
  for (const [a, b] of [['Kondensator', 'Kondensatoren'], ['Reihenschaltung', 'Reihen- und Parallelschaltung'], ['Kirchhoffsche Regeln', 'Kirchhoffschen Regeln'], ['Ohmsches Gesetz', 'Das ohmsche Gesetz']]) assert.ok(sameTopic(a!, b!), `${a} / ${b}`);
  for (const [a, b] of [['Spannung', 'Spannungsteiler'], ['Wechselstrom', 'Wechselrichter'], ['Reihenschaltung', 'Parallelschaltung'], ['IPv4', 'IPv6'], ['OSI', 'TCP']]) assert.ok(!sameTopic(a!, b!), `${a} / ${b}`);
});

test('what was announced comes first, then what several places speak for, each with its reasons', () => {
  const s = scope({
    notes: [note('In der Klausur kommen Kondensatoren und Spulen dran'), note('Heute Drehstrom'), note('Goethe', { subject: 'Deutsch' })],
    rooms: [
      { id: 'c', name: 'Elektrotechnik GET22 Kaya', link: 'https://moodle.example/c', items: [file('Hallo', 'Allgemeines'), file('AB 1 Drehstrom', 'Drehstrom'), file('Messung Kondensator', 'Labor'), file('Skript', 'Transformator')] },
      { id: 'd', name: 'Deutsch GET22', link: 'https://moodle.example/d', items: [file('Faust', 'Drama')] }
    ],
    tasks: [task('h1', 'homework', 'Arbeitsblatt Kondensator', '2027-01-06'), task('h2', 'homework', 'S. 12 Nr. 3', '2027-01-07'), task('h3', 'homework', 'Faust lesen', '2027-01-07', { subject: 'Deutsch' })]
  });
  assert.deepEqual(names(s, 'said'), ['Kondensatoren', 'Spulen']);
  assert.deepEqual(names(s, 'likely'), ['Drehstrom']);
  assert.deepEqual(names(s, 'maybe').sort(), ['Labor', 'Transformator']);
  assert.deepEqual(s.topics[0]!.clues.map((c) => [c.from, c.text]), [['note', 'In der Klausur kommen Kondensatoren und Spulen dran'], ['room', 'Messung Kondensator'], ['homework', 'Arbeitsblatt Kondensator']]);
  assert.deepEqual(s.read, [{ from: 'room', n: 4 }, { from: 'homework', n: 2 }, { from: 'note', n: 2 }]);
});

test('what the last test was about is told apart from what came since', () => {
  const s = scope({
    tasks: [task('old', 'test', 'Klausur: Ohmsches Gesetz', '2026-12-01', { done: at }), task('h0', 'homework', 'Arbeitsblatt Widerstand', '2026-11-20'), task('h1', 'homework', 'Arbeitsblatt Kondensator', '2027-01-06')],
    rooms: [{ id: 'c', name: 'Elektrotechnik', link: 'https://moodle.example/c', items: [file('a', 'Einstieg'), file('b', 'Ohmsches Gesetz'), file('c', 'Kondensatoren'), file('d', 'Spulen')] }]
  });
  assert.deepEqual(s.last, { day: '2026-12-01', text: 'Klausur: Ohmsches Gesetz' });
  assert.deepEqual(names(s, 'likely'), ['Kondensatoren', 'Spulen']);
  assert.deepEqual(s.topics.filter((x) => x.later).map((x) => x.name), ['Kondensatoren', 'Spulen']);
  assert.equal(s.topics.find((x) => x.name === 'Ohmsches Gesetz')!.before, true);
  assert.equal(s.topics.at(-1)!.name, 'Ohmsches Gesetz');
  assert.ok(!names(s).includes('Widerstand'), 'homework from before the last test counts no more');
});

test('what is said to be left out is put aside, whatever else speaks for it', () => {
  const s = scope({
    notes: [note('Klausur: Kondensatoren kommen dran, Drehstrom nicht'), note('Heute Drehstrom', { date: '2027-01-09' })],
    rooms: [{ id: 'c', name: 'Elektrotechnik', link: 'https://x', items: [file('a', 'Drehstrom')] }]
  });
  assert.deepEqual(names(s, 'said'), ['Kondensatoren']);
  assert.deepEqual(s.topics.filter((x) => x.not).map((x) => [x.name, x.clues[0]!.text]), [['Drehstrom', 'Klausur: Kondensatoren kommen dran, Drehstrom nicht']]);
});

test('messages, lessons, the notebook and courses speak for a topic too', () => {
  const page = { id: 'p', subject: 'ET', title: 'Magnetfeld', blocks: [{ id: 'b', kind: 'h', text: 'Spulen', at: 1 }], createdAt: at, changedAt: '2027-01-09T10:00:00.000Z' } as NotePage;
  const s = testScope({
    test: { ...exam, subject: 'ET' }, tasks: [], rooms: [], notes: [], pages: [page], sheets: [],
    news: [{ id: 'n', kind: 'message', title: 'Klausur ET', text: 'Themen: Spulen, Drehstrom', day: '2027-01-07' }, { id: 'n2', kind: 'message', title: 'Klausur Mathe', text: 'Themen: Ableitungen', day: '2027-01-07' }],
    lessons: [{ day: '2027-01-11', start: '08:00', end: '09:30', subject: 'ET', room: '1', note: 'Magnetfeld' }, { day: '2027-01-12', start: '08:00', end: '09:30', subject: 'ET', room: '1', note: 'Vertretung, Raum 12' }],
    courses: [{ id: 'k', title: 'ET', units: [{ id: 'u', title: 'Drehstrom' }, { id: 'v', title: 'Halbleiter' }] }]
  });
  assert.deepEqual(names(s, 'said'), ['Spulen', 'Drehstrom']);
  assert.deepEqual(names(s, 'likely'), ['Magnetfeld']);
  assert.ok(!names(s).includes('Halbleiter'), 'a course alone says nothing about a test');
  assert.deepEqual(s.topics.find((x) => x.name === 'Drehstrom')!.clues.map((c) => c.from), ['news', 'course']);
});

test('notes about anything else than the lessons bring no topics', () => {
  const s = scope({ notes: ['Frau Lenz krank', 'Bitte 3 Euro mitbringen', 'Hefte abgeben!!', 'Erörterung: erst das schwächste Argument, das stärkste zum Schluss.', 'Klausur: Gedichtanalyse, Taschenrechner nicht nötig'].map((x) => note(x)) });
  assert.deepEqual(names(s), ['Gedichtanalyse', 'Erörterung']);
});

test('the name of the test itself counts as announced', () => {
  assert.deepEqual(names(scope({ test: { ...exam, text: 'Klausur 2: Kapitel 3 und 4' } }), 'said'), ['Kapitel 3', 'Kapitel 4']);
  assert.deepEqual(names(scope({ test: { ...exam, text: 'Klausur 2' } })), []);
});

test('with nothing to go by there is nothing, and no subject takes nobody else’s things', () => {
  assert.deepEqual(scope(), { topics: [], sheets: [], read: [] });
  const s = testScope({ test: { ...exam, subject: '' }, tasks: [task('h', 'homework', 'Kondensator', '2027-01-06')], notes: [note('Heute Drehstrom')], news: [], rooms: [{ id: 'c', name: 'ET', link: 'https://x', items: [file('a', 'Spulen')] }], lessons: [], pages: [], sheets: [], courses: [] });
  assert.deepEqual(s.topics, []);
});

test('a big room stays quick and short', () => {
  const items = Array.from({ length: 1500 }, (_, i) => file(`Datei ${i} Begriff${i}x`, i % 3 ? `Bereich${i % 200}` : undefined));
  const start = performance.now();
  const s = scope({ rooms: [{ id: 'c', name: 'Elektrotechnik', link: 'https://x', items }] });
  assert.equal(s.topics.length, 24);
  assert.ok(performance.now() - start < 1500, `${performance.now() - start} ms`);
});
