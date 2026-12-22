import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayTimes, type DayPrefs, type DayTimes } from './dayPlan.ts';

const prefs: DayPrefs = { way: 90, from: '18:00', freeFrom: '11:00', to: '21:00' };
const school = [{ start: '07:30', end: '09:00' }, { start: '09:20', end: '14:30' }];
const show = (d: DayTimes) => d.entries.map((e) => `${e.from}${'to' in e ? `-${e.to}` : ''} ${e.kind === 'work' ? e.key : e.kind}`);
const plan = (more: Partial<Parameters<typeof dayTimes>[0]> = {}) => dayTimes({ lessons: school, fixed: [], work: [], prefs, ...more });

test('school, home, learning at the time that was picked, then free', () => {
  assert.deepEqual(show(plan({ work: [{ key: 'IT', minutes: 38 }, { key: 'WiSo', minutes: 25 }] })), ['07:30-14:30 school', '16:00 home', '18:00-18:40 IT', '18:50-19:15 WiSo', '19:15 free']);
  assert.deepEqual(show(plan()), ['07:30-14:30 school', '16:00 home', '16:00 free']);
  assert.deepEqual(plan({ lessons: [] }).entries, []);
});

test('a day without school starts at its own time', () => {
  assert.deepEqual(show(plan({ lessons: [], work: [{ key: 'IT', minutes: 60 }] })), ['11:00-12:00 IT', '12:00 free']);
});

test('learning goes round what is fixed, in two parts when that is worth it', () => {
  const training = [{ start: '18:30', end: '19:30' }];
  assert.deepEqual(show(plan({ fixed: training, work: [{ key: 'IT', minutes: 60 }] })), ['07:30-14:30 school', '16:00 home', '18:00-18:30 IT', '18:30-19:30 fixed', '19:40-20:10 IT', '20:10 free']);
  // Ten minutes more are not worth a second start.
  assert.deepEqual(show(plan({ fixed: training, work: [{ key: 'IT', minutes: 40 }] })), ['07:30-14:30 school', '16:00 home', '18:30-19:30 fixed', '19:40-20:20 IT', '20:20 free']);
  // Something right at the start.
  assert.deepEqual(show(plan({ fixed: [{ start: '17:45' }], work: [{ key: 'IT', minutes: 30 }] })).slice(2), ['17:45-18:45 fixed', '18:55-19:25 IT', '19:25 free']);
});

test('a full day starts earlier, but not before a rest at home, and says what is left', () => {
  const long = plan({ work: [{ key: 'IT', minutes: 120 }, { key: 'WiSo', minutes: 90 }] });
  assert.deepEqual(show(long).slice(2), ['17:15-19:15 IT', '19:25-20:55 WiSo', '20:55 free']);
  const much = plan({ work: [{ key: 'IT', minutes: 200 }, { key: 'WiSo', minutes: 200 }] });
  assert.equal(show(much)[2], '16:30-19:50 IT');
  assert.deepEqual(much.left.map((w) => w.key), ['WiSo']);
  assert.ok(!show(much).some((x) => x.endsWith('free')));
});

test('today: what was missed moves to now, what has just begun stays', () => {
  const work = [{ key: 'IT', minutes: 40 }];
  assert.equal(show(plan({ work, now: '18:20' }))[2], '18:00-18:40 IT');
  assert.equal(show(plan({ work, now: '19:02' }))[2], '19:05-19:45 IT');
  assert.deepEqual(plan({ work, now: '20:58' }).left.map((w) => w.key), ['IT']);
});

test('nothing ever overlaps or runs past the end, whatever the day looks like', () => {
  let seed = 7;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  for (let i = 0; i < 2000; i++) {
    const fixed = Array.from({ length: random(4) }, () => { const s = 600 + random(700); return { start: time(s), ...(random(3) ? { end: time(Math.min(1439, s + 10 + random(150))) } : {}) }; });
    const work = Array.from({ length: random(5) }, (_, k) => ({ key: String(k), minutes: 1 + random(90) }));
    const d = plan({ fixed, work, lessons: random(2) ? school : [], ...(random(2) ? { now: time(random(1440)) } : {}) });
    const placed = d.entries.filter((e) => e.kind === 'work');
    const busy = d.entries.filter((e) => e.kind === 'fixed' || e.kind === 'school');
    for (const [n, p] of placed.entries()) {
      assert.ok(p.from < p.to && p.to <= '21:00', JSON.stringify(d));
      assert.ok(busy.every((b) => p.to <= b.from || p.from >= b.to), JSON.stringify(d));
      assert.ok(n === 0 || placed[n - 1]!.to <= p.from, JSON.stringify(d));
    }
    // Every minute is either in the plan or named as left.
    const span = (a: string, b: string) => (Number(b.slice(0, 2)) - Number(a.slice(0, 2))) * 60 + Number(b.slice(3)) - Number(a.slice(3));
    for (const w of work) {
      const got = placed.filter((p) => p.key === w.key).reduce((s, p) => s + span(p.from, p.to), 0) + d.left.filter((l) => l.key === w.key).reduce((s, l) => s + l.minutes, 0);
      assert.equal(got, Math.max(5, Math.ceil(w.minutes / 5) * 5), JSON.stringify({ w, d }));
    }
  }
});
