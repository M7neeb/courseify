import { test } from 'node:test';
import assert from 'node:assert/strict';
import { studyPlans } from './studyPlan.ts';
import { hardFrom, topicPlan, topicsIn, type TopicPlanInput } from './topicPlan.ts';
import type { Hard, Known, StudyLog } from './types.ts';

const T = '2027-01-11'; // a Monday
const topic = (id: string, hard: Hard = 2, known: Known = 0) => ({ id, name: id.toUpperCase(), hard, known });
const plan = (more: Partial<TopicPlanInput>) => topicPlan({ topics: [topic('a')], due: '2027-01-21', today: T, ...more })!;
const minutes = (p: ReturnType<typeof plan>, id: string) => p.days.flatMap((d) => d.steps).reduce((n, s) => n + (s.kind === 'topic' && s.topicId === id ? s.minutes : 0), 0);
const did = (topic: string, day: string, went: StudyLog['went'] = 'ok'): StudyLog => ({ topic, at: new Date(`${day}T17:00:00`).toISOString(), went });

test('hard and unknown topics get more time than easy and known ones', () => {
  const p = plan({ topics: [topic('hard', 3, 0), topic('easy', 1, 0), topic('known', 3, 3)] });
  assert.ok(minutes(p, 'hard') > 1.5 * minutes(p, 'easy'), JSON.stringify(p.days));
  assert.ok(minutes(p, 'hard') > 2 * minutes(p, 'known'));
  // What is known already is only repeated.
  assert.ok(p.days.flatMap((d) => d.steps).every((s) => s.kind !== 'topic' || s.topicId !== 'known' || s.repeat));
});

test('learning comes first, then repeating at growing gaps, and a look over everything the day before', () => {
  const p = plan({});
  assert.deepEqual(p.days.at(-1), { day: '2027-01-20', steps: [{ kind: 'check', done: false, minutes: 15 }] });
  const seen = p.days.filter((d) => d.steps.some((s) => s.kind === 'topic'));
  const kinds = seen.map((d) => d.steps[0]!.kind === 'topic' && (d.steps[0] as { repeat: boolean }).repeat);
  assert.deepEqual([...kinds].sort(), kinds);
  assert.ok(kinds.filter((x) => !x).length === 2 && kinds.filter(Boolean).length >= 1, JSON.stringify(p.days));
});

test('every topic is learned before the test, even when it is tomorrow', () => {
  for (const days of [1, 2, 3, 5, 9, 14]) {
    for (const n of [1, 3, 8]) {
      const due = new Date(Date.parse(`${T}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
      const p = plan({ due, topics: Array.from({ length: n }, (_, i) => topic(`t${i}`, ((i % 3) + 1) as Hard, (i % 3) as Known)) });
      for (let i = 0; i < n; i++) assert.ok(minutes(p, `t${i}`) > 0, `${days} days, ${n} topics, t${i}`);
      assert.ok(p.days.every((d) => d.day >= T && d.day < due));
      assert.ok(p.days.at(-1)!.steps.some((s) => s.kind === 'check'));
    }
  }
});

test('a session is ticked today and changes tomorrow: badly means again, well means later', () => {
  const start = plan({});
  const list = start.days[0]!.steps;
  const after = plan({ log: [did('a', T)] });
  assert.deepEqual(after.days[0]!.steps, list.map((s) => ({ ...s, done: true })));
  const next = (went: StudyLog['went']) => plan({ today: '2027-01-12', log: [did('a', T, went)] });
  assert.ok(minutes(next('bad'), 'a') > minutes(next('ok'), 'a'));
  assert.ok(next('good').ready > start.ready && next('bad').ready < next('ok').ready);
  // Something done that was not on the list still shows.
  const extra = plan({ topics: [topic('a'), topic('b', 1, 3)], log: [did('b', T, 'good')] });
  assert.ok(extra.days[0]!.steps.some((s) => s.kind === 'topic' && s.topicId === 'b' && s.done));
});

test('days off stay free, weekdays with more time get more', () => {
  const p = plan({ topics: ['a', 'b', 'c', 'd'].map((x) => topic(x, 3)), freeDays: new Set(['2027-01-13']), restDays: [0], room: (d) => (d === '2027-01-12' ? 120 : 30) });
  const on = (day: string) => (p.days.find((d) => d.day === day)?.steps ?? []).reduce((n, s) => n + s.minutes, 0);
  assert.equal(on('2027-01-13') + on('2027-01-17'), 0);
  assert.ok(on('2027-01-12') > on('2027-01-11'));
});

test('nothing to plan: no topics, or the test is over; on the day itself the list is empty', () => {
  assert.equal(topicPlan({ topics: [], due: T, today: T }), null);
  assert.equal(topicPlan({ topics: [topic('a')], due: '2027-01-10', today: T }), null);
  assert.deepEqual(plan({ due: T }).days, [{ day: T, steps: [] }]);
});

test('next to a course: a far test is started two weeks before, and a nearer one has its days first', () => {
  const all = (goals: Parameters<typeof studyPlans>[0]['goals']) => studyPlans({ goals, today: T, progress: {}, mastery: {}, studyTime: [30, 30, 30, 30, 30, 30, 30], minutesOf: () => 10, trialMinutes: () => 20 });
  const far = all([{ key: 'far', due: '2027-02-20', topics: [topic('a')] }]).get('far')!;
  assert.equal(far.days.find((d) => d.steps.length > 0)!.day, '2027-02-06');
  const both = all([{ key: 'x', due: '2027-01-14', topics: [topic('a', 3), topic('b', 3)] }, { key: 'y', due: '2027-01-22', topics: [topic('c')] }]);
  const min = (k: string) => both.get(k)!.days[0]!.steps.reduce((n, s) => n + s.minutes, 0);
  assert.ok(min('x') > 0 && min('y') === 0);
});

test('topics are read out of what the teacher wrote', () => {
  assert.deepEqual(topicsIn('Klausur 1: Ohm, Kirchhoff und Leistung'), ['Ohm', 'Kirchhoff', 'Leistung']);
  assert.deepEqual(topicsIn('Reihen- und Parallelschaltung'), ['Reihen- und Parallelschaltung']);
  assert.deepEqual(topicsIn('KA 1'), []);
  assert.deepEqual(topicsIn('Vokabeltest Unit 4'), ['Unit 4']);
});

test('the marks say how hard a subject probably is', () => {
  assert.deepEqual([hardFrom(null), hardFrom(4.1), hardFrom(1.7), hardFrom(2.8), hardFrom(5, 'points'), hardFrom(12, 'points'), hardFrom(50, 'percent')], [2, 3, 1, 2, 3, 1, 3]);
});
