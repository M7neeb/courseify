import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPaper, buildPaper, knownBy, markOf, markPaper, paperMinutes, percentOf, pointsOf, sourcesFor, type PaperItem } from './practiceTest.ts';
import { mergeTasks, readTasks } from './homework.ts';
import { topicPlan } from './topicPlan.ts';
import type { Course, OwnCard, Task, Topic } from './types.ts';

const at = '2027-01-10T10:00:00.000Z';
const quiz = (id: string, prompts: string[]) => ({ id: `${id}-b`, type: 'quiz', questions: prompts.map((prompt, i) => ({ id: `${id}-q${i}`, kind: 'true-false', prompt, answer: true })) });
const lesson = (id: string, title: string, prompts = ['A?', 'B?', 'C?', 'D?']) => ({ id, title, blocks: [quiz(id, prompts)] });
const course = (id: string, title: string, subject: string, units: [string, ReturnType<typeof lesson>[]][]) =>
  ({ schemaVersion: 2, id, title, subject, language: 'de', modules: units.map(([name, lessons], i) => ({ id: `${id}-m${i}`, title: name, lessons })) }) as unknown as Course;
const card = (front: string, back: string, deck: string): OwnCard => ({ id: `${deck}/${front}`, front, back, deck, createdAt: at, changedAt: at });
const topic = (name: string, known: Topic['known'] = 1, hard: Topic['hard'] = 2): Topic => ({ id: name, name, hard, known });

const courses = [
  course('et', 'Schaltungen', 'Elektrotechnik', [
    ['Ohm und Widerstand', [lesson('ohm', 'Das Ohmsche Gesetz'), lesson('leit', 'Der Leitwert')]],
    ['Netze', [lesson('reihe', 'Reihenschaltung'), lesson('masche', 'Maschenregel', ['Was gilt in der Reihenschaltung?', 'Und sonst?'])]]
  ]),
  course('prog', 'Python', 'Programmieren', [['Bausteine', [lesson('fn', 'Funktionen')]]]),
  course('se', 'Modelle', 'Softwareentwicklung', [['Vorgehen', [lesson('v', 'Das V-Modell'), lesson('w', 'Das Wasserfallmodell')]]])
];
const cards = [card('dog', 'Hund', 'Englisch Unit 4'), card('cat', 'Katze', 'Englisch Unit 5'), card('Mitose', 'Zellteilung', 'Biologie'), card('Niere', 'Organ', 'Biologie')];
const find = (subject: string, name: string) =>
  sourcesFor({ name }, subject, { courses, cards }).map((s) => (s.kind === 'lesson' ? `${s.lessonId}:${s.questions.length}` : s.kind === 'drill' ? s.drill : `${s.deck}:${s.cards.length}`));

test('a topic finds its lessons, single questions, drills and cards', () => {
  // The whole lesson, and the one question about it in another.
  assert.deepEqual(find('Elektrotechnik', 'Reihenschaltung'), ['reihe:4', 'masche:1', 'series']);
  // Written another way, and with the short name of the subject.
  assert.deepEqual(find('ET', 'Reihen- und Parallelschaltung').slice(0, 1), ['reihe:4']);
  assert.ok(find('ET', 'Kirchhoffsche Gesetze').includes('masche:2'));
  assert.deepEqual(find('Biologie', 'Mitose'), ['Biologie:1']);
});

test('a lesson with the name of the topic keeps the rest of its unit out', () => {
  assert.deepEqual(find('Elektrotechnik', 'Ohmsches Gesetz'), ['ohm:4', 'ohm']);
});

test('the same word in another subject is something else, unless the subjects belong together', () => {
  assert.deepEqual(find('Mathe', 'Funktionen'), []);
  assert.deepEqual(find('Physik', 'Ohmsches Gesetz'), ['ohm:4', 'ohm']);
  assert.deepEqual(find('Mathe', 'Lineare Gleichungssysteme'), []);
  assert.deepEqual(find('', 'Reihenschaltung'), ['series']);
});

test('the lesson that is only about the topic comes first', () => {
  const two = [course('x', 'X', 'Elektrotechnik', [['Netze', [lesson('mix', 'Aufgaben: Widerstand, Spannungsfall, Reihenschaltung'), lesson('pure', 'Reihenschaltung')]]])];
  assert.deepEqual(sourcesFor({ name: 'Reihenschaltung' }, 'ET', { courses: two, cards: [] }).flatMap((s) => (s.kind === 'lesson' ? [s.lessonId] : [])), ['pure', 'mix']);
});

test('models and units are told apart by their letter and number', () => {
  assert.deepEqual(find('Softwareentwicklung', 'V-Modell'), ['v:4']);
  assert.deepEqual(find('Englisch', 'Vokabeln Unit 4'), ['Englisch Unit 4:1']);
});

test('a test that only has a number is about the whole subject', () => {
  assert.equal(find('Elektrotechnik', 'Klausur 2').length, 4);
  assert.deepEqual(find('Englisch', 'Klausur'), ['Englisch Unit 4:1', 'Englisch Unit 5:1']);
});

const parts = (topics: Topic[], subject = 'Elektrotechnik') => topics.map((x) => ({ topic: x, sources: sourcesFor(x, subject, { courses, cards }) }));

test('every topic is asked about, hard and shaky ones more, and nothing twice', () => {
  const items = buildPaper(parts([topic('Reihenschaltung', 3, 1), topic('Ohmsches Gesetz', 0, 3), topic('Gedichte')]), 10, 7);
  const of = (id: string) => items.filter((x) => x.topicId === id);
  assert.equal(items.length, 10);
  assert.ok(of('Ohmsches Gesetz').length > of('Reihenschaltung').length);
  // Nothing in the app: one question in own words, however long the test is.
  assert.deepEqual(of('Gedichte').map((x) => x.from), ['own']);
  assert.equal(new Set(items.map((x) => x.id)).size, 10);
  const asked = items.flatMap((x) => (x.from === 'course' ? [x.question.id] : []));
  assert.equal(new Set(asked).size, asked.length);
  // Two topics that share a lesson do not ask the same question again.
  const twins = buildPaper(parts([topic('Reihenschaltung'), { ...topic('Reihenschaltung'), id: 'again' }]), 25, 3).flatMap((x) => (x.from === 'course' ? [x.question.id] : []));
  assert.equal(new Set(twins).size, twins.length);
});

test('the same seed makes the same test, another one a different test, and more topics than questions all fit', () => {
  const list = parts([topic('Reihenschaltung'), topic('Ohmsches Gesetz')]);
  assert.deepEqual(buildPaper(list, 8, 1), buildPaper(list, 8, 1));
  assert.notDeepEqual(buildPaper(list, 8, 1), buildPaper(list, 8, 2));
  assert.equal(buildPaper(parts(Array.from({ length: 12 }, (_, i) => topic(`Thema ${'abcdefghijkl'[i]}xyz`))), 8, 1).length, 12);
  assert.deepEqual(buildPaper([], 8, 1), []);
  assert.ok(paperMinutes(buildPaper(list, 8, 1)) >= 5);
});

test('points become a mark, by topic and in all', () => {
  const items = [{ id: 'a', topicId: 'x', from: 'own' }, { id: 'b', topicId: 'x', from: 'own' }, { id: 'c', topicId: 'y', from: 'own' }] as PaperItem[];
  const paper = markPaper(items, { a: 1, b: 0.5 }, new Date(at));
  assert.deepEqual(paper, { at, right: 1.5, total: 3, parts: [{ topic: 'x', right: 1.5, total: 2 }, { topic: 'y', right: 0, total: 1 }] });
  assert.equal(percentOf(paper), 50);
  assert.deepEqual([100, 92, 91, 81, 67, 50, 49, 30, 29, 0].map(markOf), [1, 1, 2, 2, 3, 4, 5, 5, 6, 6]);
  assert.deepEqual([100, 95, 94, 50, 45, 40, 20, 19].map(pointsOf), [15, 15, 14, 6, 5, 4, 1, 0]);
});

test('what is known moves with the result, a single question only one step', () => {
  assert.equal(knownBy(2, { right: 0, total: 1 }), 1);
  assert.equal(knownBy(3, { right: 1, total: 5 }), 0);
  assert.equal(knownBy(0, { right: 5, total: 6 }), 2);
  assert.equal(knownBy(1, { right: 6, total: 6 }), 3);
  assert.equal(knownBy(3, { right: 4, total: 5 }), 3);
  assert.equal(knownBy(1, { right: 2.5, total: 4 }), 1);
});

const school: Task = { id: 't', kind: 'test', subject: 'ET', text: 'Ohm, Reihenschaltung', due: '2027-01-20', createdAt: at, changedAt: at };

test('the plan gives more time to what went badly', () => {
  const topics = [topic('Ohm', 3), topic('Reihenschaltung', 3)];
  const paper = { at: '2027-01-11T10:00:00.000Z', right: 5, total: 10, parts: [{ topic: 'Ohm', right: 0, total: 5 }, { topic: 'Reihenschaltung', right: 5, total: 5 }] };
  const [after] = applyPaper([{ ...school, topics }], 't', paper, topics);
  const minutes = (task: Task, name: string) => topicPlan({ topics: task.topics!, log: task.log, due: task.due, today: '2027-01-12' })!.days.flatMap((d) => d.steps).filter((s) => s.kind === 'topic' && s.title === name).reduce((n, s) => n + s.minutes, 0);
  assert.ok(minutes(after!, 'Ohm') > minutes({ ...school, topics }, 'Ohm') + 30);
  assert.ok(minutes(after!, 'Reihenschaltung') <= minutes({ ...school, topics }, 'Reihenschaltung'));
  assert.equal(after!.papers!.length, 1);
});

test('results are kept when reading and from both devices, and broken ones are dropped', () => {
  const paper = (day: string) => ({ at: `2027-01-${day}T10:00:00.000Z`, right: 2.5, total: 4, parts: [{ topic: 'Ohm', right: 2.5, total: 4 }] });
  assert.deepEqual(readTasks([{ ...school, papers: [paper('11'), { at: 'x' }, { ...paper('12'), right: 9 }, null, { ...paper('13'), right: 0.3 }] }])[0]!.papers, [paper('11')]);
  const merged = mergeTasks([{ ...school, papers: [paper('12')] }], [{ ...school, papers: [paper('11')], changedAt: '2027-01-15T10:00:00.000Z' }], {});
  assert.deepEqual(merged[0]!.papers, [paper('11'), paper('12')]);
});

test('a topic that only a drill knows still makes a whole test, with problems that differ', () => {
  const items = buildPaper([{ topic: topic('Quadratische Funktionen', 2, 1), sources: [{ kind: 'drill', drill: 'quadratic' }] }], 8, 5);
  assert.deepEqual(items.map((x) => x.from), Array(8).fill('drill'));
  assert.equal(new Set(items.map((x) => (x.from === 'drill' ? JSON.stringify(x.problem.prompt) : ''))).size, 8);
});
