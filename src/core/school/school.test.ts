import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readIcs } from './ics.ts';
import { readExercises, readIservCalendar } from './iserv.ts';
import { moodleFetch, moodleSite, moodleToken, readContents, readGrades, readMoodle, readSubmission } from './moodle.ts';
import { pageShape, shapeOf } from './parts.ts';
import { plain, soundsLikeTest } from './text.ts';
import { SchoolError } from './types.ts';
import { joinLessons, oneTimeCode, readExams, readHomework, readRpcLessons, readUntisCode, readWeek, readWeekTests, oneOff } from './untis.ts';

test('the one-time code follows the standard (RFC 6238)', async () => {
  // The secret "12345678901234567890" of the RFC, written the way Untis writes a key.
  const key = 'GEZDGNBVGY3TQOJQ GEZDGNBVGY3TQOJQ';
  assert.equal(await oneTimeCode(key, 59_000), '287082');
  assert.equal(await oneTimeCode(key, 1111111109_000), '081804');
  assert.equal(await oneTimeCode(key, 20000000000_000), '353130');
  assert.equal(await oneTimeCode('not a key!', 0), null);
});

test('the Untis QR code is read, and only for an Untis server', () => {
  const code = 'untis://setschool?url=erato.webuntis.com&school=bk-nord&user=max.m&key=GEZDGNBVGY3TQOJQ&schoolNumber=123';
  assert.deepEqual(readUntisCode(code), { server: 'erato.webuntis.com', school: 'bk-nord', user: 'max.m', key: 'GEZDGNBVGY3TQOJQ' });
  assert.equal(readUntisCode(code.replace('erato.webuntis.com', 'evil.example')), null);
  assert.equal(readUntisCode('https://example.org'), null);
});

const week = {
  data: { result: { data: {
    elements: [{ type: 3, id: 7, name: 'M', longName: 'Mathematik' }, { type: 3, id: 8, name: 'E', longName: 'Englisch' }, { type: 4, id: 1, name: 'B12' }],
    elementPeriods: { 42: [
      { date: 20261222, startTime: 730, endTime: 815, elements: [{ type: 3, id: 7 }, { type: 4, id: 1 }], cellState: 'STANDARD', is: { standard: true } },
      { date: 20261222, startTime: 815, endTime: 900, elements: [{ type: 3, id: 7 }, { type: 4, id: 1 }], cellState: 'STANDARD', is: { standard: true } },
      { date: 20261222, startTime: 920, endTime: 1005, elements: [{ type: 3, id: 8 }], cellState: 'CANCEL', is: { cancelled: true }, substText: 'Frau K. ist krank' },
      { date: 20261222, startTime: 1005, endTime: 1050, elements: [{ type: 3, id: 7 }], cellState: 'SUBSTITUTION', is: { substitution: true } },
      { date: 20261222, startTime: 1100, endTime: 1030, elements: [{ type: 3, id: 7 }] }
    ] }
  } } }
};

test('an Untis week: names, rooms, cancelled and changed lessons, double periods joined', () => {
  assert.deepEqual(joinLessons(readWeek(week, 42)!), [
    { day: '2026-12-22', start: '07:30', end: '09:00', subject: 'Mathematik', short: 'M', room: 'B12' },
    { day: '2026-12-22', start: '09:20', end: '10:05', subject: 'Englisch', short: 'E', room: '', state: 'cancelled', note: 'Frau K. ist krank' },
    { day: '2026-12-22', start: '10:05', end: '10:50', subject: 'Mathematik', short: 'M', room: '', state: 'changed' }
  ]);
  assert.equal(readWeek({ data: { error: 'no right' } }, 42), null);
  assert.deepEqual(readRpcLessons({ result: [{ date: 20261222, startTime: 730, endTime: 815, su: [{ name: 'M', longname: 'Mathematik' }], ro: [{ name: 'B12' }], code: 'cancelled' }] }), [{ day: '2026-12-22', start: '07:30', end: '08:15', subject: 'Mathematik', room: 'B12', state: 'cancelled' }]);
});

test('lessons are joined over a short break only, and not across another lesson', () => {
  const l = (start: string, end: string, subject = 'M') => ({ day: '2026-12-22', start, end, subject, room: '' });
  assert.equal(joinLessons([l('08:00', '08:45'), l('08:50', '09:35')]).length, 1);
  assert.equal(joinLessons([l('08:00', '08:45'), l('09:05', '09:50')]).length, 2);
  assert.equal(joinLessons([l('08:00', '08:45'), l('08:45', '08:50', 'E'), l('08:50', '09:35')]).length, 3);
});

test('Untis homework and exams become tasks with the same id every time', () => {
  assert.deepEqual(readHomework({ data: { homeworks: [{ id: 5, lessonId: 9, dueDate: 20261223, text: 'S. 43 Nr. 2', remark: '', completed: true }, { id: 6, lessonId: 1, dueDate: 'x', text: 'y' }], lessons: [{ id: 9, subject: 'Mathematik (M)' }] } }), [
    { id: 'untis-h5', kind: 'homework', subject: 'Mathematik', text: 'S. 43 Nr. 2', due: '2026-12-23', done: true }
  ]);
  assert.deepEqual(readExams({ data: { exams: [{ id: 3, examDate: 20270110, startTime: 800, subject: 'IT', name: 'Klausur 2', text: 'Netzwerke' }, { examDate: 20270115, startTime: 800, subject: 'WiSo', name: '' }] } }), [
    { id: 'untis-e3', kind: 'test', subject: 'IT', text: 'Klausur 2. Netzwerke', due: '2027-01-10' },
    { id: 'untis-e20270115-800-WiSo', kind: 'test', subject: 'WiSo', text: '', due: '2027-01-15' }
  ]);
  for (const junk of [null, 1, [], {}, { data: null }, { data: { homeworks: [null], exams: [3] } }]) assert.deepEqual([...readHomework(junk), ...readExams(junk)], []);
});

test('the IServ calendar feed and the table of exercises', () => {
  const { events, tasks } = readIservCalendar([
    { id: 'a', title: 'Projektwoche', start: '2027-01-11', end: '2027-01-16', allDay: true },
    { id: 'b', title: 'Elternabend', start: '2027-01-12T19:00:00+01:00', end: '2027-01-12T20:30:00+01:00', allDay: false, location: 'Aula' },
    { id: 'c', title: 'Klausur Mathe', start: '2027-01-13T08:00:00+01:00', end: '2027-01-13T09:30:00+01:00' },
    null, { title: 'ohne Tag' }
  ]);
  assert.deepEqual(events, [
    { id: 'iserv-a-2027-01-11', title: 'Projektwoche', day: '2027-01-11', end: '2027-01-15' },
    { id: 'iserv-b-2027-01-12', title: 'Elternabend', day: '2027-01-12', start: '19:00', endTime: '20:30', note: 'Aula' }
  ]);
  assert.deepEqual(tasks, [{ id: 'iserv-c-2027-01-13', kind: 'test', subject: '', text: 'Klausur Mathe', due: '2027-01-13', detail: '08:00–09:30' }]);
  const html = `<table id="crud-table"><thead><tr><th>Aufgabe</th></tr></thead><tbody>
    <tr><td><a href="https://s.de/iserv/exercise/show/17">Gedicht &amp; Analyse</a></td><td>04.01.2027</td><td><span data-date="2027-01-08T18:00:00+01:00">in 2 Wochen</span></td><td>(keine)</td></tr>
    <tr><td><a href="/iserv/exercise/show/18">Seite 5</a></td><td>04.01.2027</td><td>9.1.2027 18:00</td></tr></tbody></table>`;
  assert.deepEqual(readExercises(html)!.map((x) => [x.id, x.text, x.due]), [['iserv-x17', 'Gedicht & Analyse', '2027-01-08'], ['iserv-x18', 'Seite 5', '2027-01-09']]);
  assert.deepEqual(readExercises('<p>Es sind keine Aufgaben vorhanden</p>'), []);
  assert.equal(readExercises('<p>something else</p>'), null);
});

test('Moodle: the address as typed, deadlines, dates and tests', () => {
  for (const typed of ['moodle.schule.de', 'https://moodle.schule.de/', 'http://moodle.schule.de/login/index.php', 'https://moodle.schule.de/my/courses.php']) assert.equal(moodleSite(typed), 'https://moodle.schule.de', typed);
  assert.equal(moodleSite('https://schule.de/moodle/login/index.php'), 'https://schule.de/moodle');
  assert.equal(moodleSite('moodle'), null);
  const at = (day: string, time: string) => new Date(`${day}T${time}:00`).getTime() / 1000;
  const data = readMoodle({ events: [
    { id: 1, name: 'Essay is due', activityname: 'Essay', modulename: 'assign', eventtype: 'due', timesort: at('2027-01-08', '23:59'), course: { shortname: 'EN' } },
    { id: 2, name: 'Test 3 opens', activityname: 'Test 3', modulename: 'quiz', eventtype: 'open', timesort: at('2027-01-05', '08:00') },
    { id: 3, name: 'Klausur Netzwerke', timesort: at('2027-01-10', '08:00'), timeduration: 5400 },
    { id: 4, name: 'Study trip', timesort: at('2027-01-20', '00:00'), timeduration: 2 * 86400 + 3600 }
  ] }, { events: [{ id: 1, name: 'x', activityname: 'Essay', modulename: 'assign', timesort: at('2027-01-08', '23:59') }] }, { errorcode: 'x' }, null);
  assert.deepEqual(data.tasks.map((x) => [x.id, x.kind, x.text, x.due]), [['moodle-1', 'homework', 'Essay', '2027-01-08'], ['moodle-3', 'test', 'Klausur Netzwerke', '2027-01-10']]);
  assert.deepEqual(data.events, [{ id: 'moodle-4', title: 'Study trip', day: '2027-01-20', end: '2027-01-22' }]);
});

test('Moodle: a wrong password, a site that lets no app in, and a token that ran out', async () => {
  const answer = (body: unknown) => (async () => new Response(JSON.stringify(body))) as unknown as typeof fetch;
  const code = (p: Promise<unknown>) => p.then(() => 'fine', (e: unknown) => (e as SchoolError).code);
  assert.equal(await moodleToken('https://m.de', 'a', 'b', answer({ token: 't' })), 't');
  assert.equal(await code(moodleToken('https://m.de', 'a', 'b', answer({ errorcode: 'invalidlogin' }))), 'login');
  assert.equal(await code(moodleToken('https://m.de', 'a', 'b', answer({ errorcode: 'enablewsdescription' }))), 'address');
  assert.equal(await code(moodleFetch({ site: 'https://m.de', token: 't' }, new Date(), answer({ errorcode: 'invalidtoken' }))), 'login');
  assert.equal(await code(moodleToken('https://m.de', 'a', 'b', (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch)), 'unreachable');
});

const ics = (...entries: string[][]) => ['BEGIN:VCALENDAR', ...entries.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');

test('a calendar link: lessons, dates over several days, folded lines, alarms ignored', () => {
  const text = ics(
    ['UID:1', 'SUMMARY:Mathe', 'LOCATION:B12', 'DTSTART;TZID=Europe/Berlin:20261222T073000', 'DTEND;TZID=Europe/Berlin:20261222T090000', 'BEGIN:VALARM', 'SUMMARY:no', 'END:VALARM'],
    ['UID:2', 'SUMMARY:Winter', '  holidays\\, at last', 'DTSTART;VALUE=DATE:20261223', 'DTEND;VALUE=DATE:20270107'],
    ['UID:3', 'SUMMARY:Klausur IT', 'DTSTART:20270110T070000Z', 'DTEND:20270110T083000Z'],
    ['UID:4', 'SUMMARY:Old', 'DTSTART;VALUE=DATE:20200101']
  );
  const data = readIcs(text, '2026-12-15', '2027-02-01', true);
  assert.deepEqual(data.lessons, [{ day: '2026-12-22', start: '07:30', end: '09:00', subject: 'Mathe', room: 'B12' }]);
  assert.deepEqual(data.events, [{ id: 'link-2-2026-12-23', title: 'Winter holidays, at last', day: '2026-12-23', end: '2027-01-06' }]);
  assert.deepEqual(data.tasks.map((x) => [x.kind, x.text]), [['test', 'Klausur IT']]);
  assert.equal(readIcs(text, '2026-12-15', '2027-02-01').lessons.length, 0);
});

test('a calendar link that repeats: every other week, a skipped day, a moved one, an end', () => {
  const days = (rule: string[], from = '2026-12-01', to = '2027-02-01') => readIcs(ics(['UID:1', 'SUMMARY:Sport', 'DTSTART:20261201T100000', 'DTEND:20261201T110000', ...rule]), from, to).events.map((e) => e.day);
  assert.deepEqual(days(['RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH;COUNT=5']), ['2026-12-01', '2026-12-03', '2026-12-15', '2026-12-17', '2026-12-29']);
  assert.deepEqual(days(['RRULE:FREQ=WEEKLY;UNTIL=20261222T225959Z', 'EXDATE:20261208T100000,20261215T100000']), ['2026-12-01', '2026-12-22']);
  // The count includes the times before the window.
  assert.deepEqual(days(['RRULE:FREQ=DAILY;COUNT=4'], '2026-12-03'), ['2026-12-03', '2026-12-04']);
  const moved = readIcs(ics(['UID:1', 'SUMMARY:Sport', 'DTSTART:20261201T100000', 'RRULE:FREQ=WEEKLY;COUNT=2'], ['UID:1', 'SUMMARY:Sport', 'RECURRENCE-ID:20261208T100000', 'DTSTART:20261209T120000']), '2026-12-01', '2027-01-01');
  assert.deepEqual(moved.events.map((e) => [e.day, e.start]), [['2026-12-01', '10:00'], ['2026-12-09', '12:00']]);
});

test('plain text out of HTML, and what sounds like a test', () => {
  assert.equal(plain('<p>F&uuml;r <b>Dich</b> &#38; mich<script>alert(1)</script></p>'), 'Für Dich & mich');
  for (const yes of ['Klausur Mathe', 'Vokabeltest', 'Test 3', 'KA Deutsch', 'Abschlussprüfung', 'Exam 1']) assert.ok(soundsLikeTest(yes), yes);
  for (const no of ['Hausarbeit abgeben', 'Kasse', 'Testament lesen', 'Example sheet', 'Latest news']) assert.ok(!soundsLikeTest(no), no);
});

test('Moodle rooms: files, links and tasks by section, what is hidden stays out, marks beside what they are for', () => {
  const raw = [{ name: 'Woche 1', modules: [
    { id: 1, instance: 11, name: 'Skript', modname: 'resource', url: 'https://m.de/mod/resource/view.php?id=1' },
    { id: 2, name: 'Abgabe', modname: 'assign', url: 'https://m.de/mod/assign/view.php?id=2', completiondata: { state: 1 } },
    { id: 3, instance: 33, name: 'Ankündigungen', modname: 'forum', url: 'https://m.de/mod/forum/view.php?id=3' },
    { id: 4, name: 'Geheim', modname: 'page', url: 'https://m.de/mod/page/view.php?id=4', uservisible: false },
    { id: 5, name: 'Nur Text', modname: 'label' }
  ] }];
  const { items, news } = readContents(raw)!;
  assert.deepEqual(items.map((x) => [x.name, x.kind, x.section, !!x.done]), [['Skript', 'file', 'Woche 1', false], ['Abgabe', 'task', 'Woche 1', true], ['Ankündigungen', 'page', 'Woche 1', false]]);
  assert.deepEqual(news, [33]);
  assert.equal(readContents({ errorcode: 'x' }), null);
  const g = readGrades({ usergrades: [{ gradeitems: [{ cmid: 2, itemtype: 'mod', gradeformatted: '17.00', grademax: 20 }, { itemtype: 'course', gradeformatted: 'Sehr gut', grademax: 100 }, { cmid: 9, itemtype: 'mod', gradeformatted: '-', grademax: 5 }] }] });
  assert.deepEqual([g.course, [...g.by]], ['Sehr gut', [[2, '17 / 20']]]);
});

test('the form of an unknown answer is told without anything that stands in it', () => {
  const secret = { name: 'Max', '4711': { mail: 'max@schule.de' }, marks: [{ value: 1.3 }], none: null };
  const shape = shapeOf(secret);
  assert.equal(shape, '{#:{mail:string},name:string,marks:[{value:number}],none:null}');
  const page = pageShape('<main id="content" class="page-content"><table class="table my-table"><tr><th>Aufgabe</th><th>max@schule.de</th></tr><tr><td>Geheim</td></tr></table></main>');
  assert.equal(page, 'main#content.page-content table.table.my-table th: Aufgabe');
});

test('tests the timetable knows of: marked ones and those a teacher wrote on the lesson', () => {
  const p = (date: number, startTime: number, endTime: number, more: object) => ({ lessonId: 5, date, startTime, endTime, elements: [{ type: 3, id: 7 }, { type: 4, id: 1 }], ...more });
  const raw = { data: { result: { data: { elements: week.data.result.data.elements, elementPeriods: { 42: [
    p(20270112, 730, 815, { is: { exam: true }, exam: { name: 'KA 1' } }), p(20270112, 815, 900, { is: { exam: true }, exam: { name: 'KA 1' } }),
    p(20270113, 730, 815, { periodText: 'Klausur Funktionen' }), p(20270114, 730, 815, { periodText: 'Klausurbesprechung' }), p(20270115, 730, 815, { periodText: 'Klausur', cellState: 'CANCEL' }), p(20270118, 730, 815, { periodText: 'Buch mitbringen' })
  ] } } } } };
  assert.deepEqual(readWeekTests(raw, 42), [
    { id: 'untis-t5-20270112', kind: 'test', subject: 'Mathematik', text: 'KA 1', due: '2027-01-12', detail: '07:30–09:00, B12' },
    { id: 'untis-t5-20270113', kind: 'test', subject: 'Mathematik', text: 'Klausur Funktionen', due: '2027-01-13', detail: '07:30–08:15, B12' }
  ]);
  const label = [1, 2, 3].map((n) => ({ id: `${n}`, kind: 'test' as const, subject: 'M', text: 'Klausurkurs', due: `2027-01-0${n}` }));
  assert.deepEqual(oneOff([...label, { id: '4', kind: 'test', subject: 'M', text: 'Klausur 1', due: '2027-01-04' }]).map((x) => x.id), ['4']);
});

test('Moodle says what was handed in and what it was worth', () => {
  assert.deepEqual(readSubmission({ lastattempt: { submission: { status: 'submitted' }, graded: true }, feedback: { gradefordisplay: '<i title="-10.00"></i>70.50&nbsp;/&nbsp;100.00' } }), { done: true, mark: '70.5 / 100' });
  assert.deepEqual(readSubmission({ lastattempt: { teamsubmission: { status: 'submitted' } }, feedback: { gradefordisplay: '-' } }), { done: true, mark: '' });
  assert.deepEqual(readSubmission({ lastattempt: { submission: { status: 'new' } } }), { done: false, mark: '' });
});
