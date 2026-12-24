// Takes the pictures for the README: docs/banner.png and docs/screenshots/. Everything in them is made up.
// Run: npm run build && node scripts/screenshots.mjs [name ...]   (needs the browser the tests use)

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const PORT = 4199;
const HOST = `http://localhost:${PORT}/`;
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const NOW = new Date('2027-01-12T10:10:00');
const only = process.argv.slice(2);

/** Runs in the page: a pupil in the middle of a school week. */
async function fill({ theme, mode, now }) {
  const db = await new Promise((done) => {
    const open = indexedDB.open('course-app');
    open.onsuccess = () => done(open.result);
  });
  const read = (store) => new Promise((done) => {
    const all = db.transaction(store).objectStore(store).getAll();
    all.onsuccess = () => done(all.result);
  });
  const courses = await read('courses');
  const tx = db.transaction(['kv', 'mastery', 'progress', 'activity', 'games'], 'readwrite');
  const kv = tx.objectStore('kv');
  const settings = await new Promise((done) => {
    const get = kv.get('settings');
    get.onsuccess = () => done(get.result ?? {});
  });
  const stamp = '2027-01-10T16:00:00.000Z';
  const own = (x) => ({ createdAt: stamp, changedAt: stamp, ...x });
  const day = (n) => {
    const d = new Date(`${now.slice(0, 10)}T12:00:00`);
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  kv.put({ ...settings, colorTheme: theme, theme: mode, uiLanguage: 'en', explanationLanguage: 'en', questionLanguage: 'en', gatingMode: 'free', profileName: 'Alex', lastBackupAt: stamp, dayTimes: { way: 45, from: '16:30', freeFrom: '11:00', to: '21:30' }, changedAt: now }, 'settings');

  // Monday to Friday, three weeks of it. Tuesday is today.
  const week = [
    [['07:30', '09:00', 'Maths', 'M', 'B12', 'Miller'], ['09:20', '10:50', 'German', 'G', 'B12', 'Schulte'], ['11:10', '12:40', 'Electronics', 'EL', 'W3', 'Kaya'], ['13:00', '14:30', 'Sport', 'SP', 'Gym', 'Voss']],
    [['07:30', '09:00', 'Electronics', 'EL', 'W3', 'Kaya'], ['09:20', '10:50', 'English', 'E', 'A07', 'Brandt'], ['11:10', '12:40', 'Computing', 'IT', 'IT2', 'Demir'], ['13:00', '14:30', 'Maths', 'M', 'B12', 'Miller']],
    [['07:30', '10:50', 'Computing', 'IT', 'IT2', 'Demir'], ['11:10', '12:40', 'Politics', 'PO', 'A02', 'Horn']],
    [['07:30', '09:00', 'Business', 'BU', 'A02', 'Horn'], ['09:20', '10:50', 'Physics', 'PH', 'N1', 'Yilmaz'], ['11:10', '12:40', 'English', 'E', 'A07', 'Brandt']],
    [['07:30', '10:50', 'Electronics', 'EL', 'W3', 'Kaya'], ['11:10', '12:40', 'History', 'HI', 'A01', 'Paul']]
  ];
  const lessons = [-1, 6, 13].flatMap((monday) => week.flatMap((list, i) => list.map(([start, end, subject, short, room, teacher]) => ({ day: day(monday + i), start, end, subject, short, room, teacher, ...(monday === -1 && i === 3 && subject === 'Physics' ? { state: 'cancelled' } : {}) }))));
  const item = (name, section, kind = 'file') => ({ name, section, kind, link: 'https://moodle.example/1' });
  kv.put([{ id: 'u', app: 'untis', name: 'North College', server: 'x.example', school: 's', user: 'a', key: 'GEZDGNBVGY3TQOJQ' }], 'schoolLogins');
  kv.put({ u: { at: now, data: { lessons, tasks: [], events: [{ id: 'untis-e', title: 'Trip', day: day(4) }], courses: [{ id: 'c1', name: 'Electronics', link: 'https://moodle.example/c', items: [item('Worksheet series circuits', 'Resistor networks'), item('Script chapter 2', 'Resistor networks'), item('Capacitors, slides', 'Capacitors')] }] } } }, 'schoolData');
  kv.put({ u: { news: [{ id: 'n1', kind: 'news', title: 'Canteen closed on Friday', text: 'Bring your own lunch.', day: day(0) }], absences: [], parts: [{ part: 'timetable', state: 'ok', n: 60 }] } }, 'schoolPrivate');
  const topic = (id, name, hard, known) => ({ id, name, hard, known });
  kv.put([
    own({ id: 't1', kind: 'test', subject: 'Electronics', text: 'Resistor networks', due: day(7), from: 'untis', topics: [topic('a', 'Series circuits', 1, 2), topic('b', 'Parallel circuits', 2, 1), topic('c', 'Kirchhoff\'s laws', 3, 0)], log: [{ topic: 'a', at: `${day(-1)}T17:00:00.000Z`, went: 'good' }] }),
    own({ id: 't2', kind: 'test', subject: 'Maths', text: 'Quadratic functions', due: day(13), from: 'untis' }),
    own({ id: 't3', kind: 'test', subject: 'English', text: 'Vocabulary unit 4', due: day(2) }),
    own({ id: 'h1', kind: 'homework', subject: 'Maths', text: 'Page 43, 2 and 3', due: day(1), hard: 2 }),
    own({ id: 'h2', kind: 'homework', subject: 'Computing', text: 'Draw the network plan', due: day(1), hard: 1 }),
    own({ id: 'h3', kind: 'homework', subject: 'German', text: 'Revise the essay', due: day(6) })
  ], 'tasks');
  kv.put([own({ id: 'm1', subject: 'Maths', name: 'Test 1', value: 2.3, scale: 'marks', weight: 2, date: '2026-10-14' }), own({ id: 'm2', subject: 'Electronics', name: 'Test 1', value: 1.7, scale: 'marks', weight: 2, date: '2026-11-20' }), own({ id: 'm3', subject: 'English', name: 'Essay', value: 2, scale: 'marks', weight: 1, date: '2026-12-08' })], 'marks');
  kv.put([
    own({ id: 'n1', subject: 'Electronics', date: day(-1), test: 't1', text: 'For the test: bring the calculator. Kirchhoff comes up for certain, with two sources in one circuit.' }),
    own({ id: 'n2', subject: 'Maths', date: day(-1), text: 'Vertex form first, then the zeros. Ask about the shortcut on page 41.' }),
    own({ id: 'n3', subject: 'English', date: day(-4), test: 't3', text: 'Unit 4 without the last box. Spelling counts.' }),
    own({ id: 'n4', subject: 'Computing', date: day(-5), text: 'The network plan needs a legend: router, switch, access point.' }),
    own({ id: 'n5', subject: 'German', date: day(-6), text: 'Essay: one argument per paragraph, each with an example from the text.' }),
    own({ id: 'n6', subject: 'Business', date: day(-5), text: 'Fixed costs stay the same however much is made. Example: the rent.' })
  ], 'subjectNotes');
  const words = [['reliable', 'zuverlässig'], ['to improve', 'verbessern'], ['although', 'obwohl'], ['the advantage', 'der Vorteil'], ['to avoid', 'vermeiden'], ['approximately', 'ungefähr'], ['the employee', 'der Mitarbeiter'], ['to consider', 'in Betracht ziehen'], ['the increase', 'der Anstieg'], ['therefore', 'deshalb']];
  kv.put(words.map(([front, back], i) => own({ id: `w-${i}`, deck: 'Unit 4', front, back, voice: 'en-GB' })), 'ownCards');
  kv.put([own({ id: 'e1', title: 'Judo', date: day(0), start: '17:30', endTime: '19:00' })], 'events');

  const studied = { 'chess-to-1000': 0.6, 'elektrotechnik-grundlagen': 0.8, 'programmieren-grundlagen': 0.5, 'linux-kommandozeile': 0.35, 'sql-detektiv': 0.3 };
  for (const course of courses) {
    const share = studied[course.id];
    if (!share) continue;
    const all = course.modules.flatMap((m) => m.lessons);
    const done = all.slice(0, Math.ceil(all.length * share));
    const points = [100, 80, 100, 50, 80, 100, 80, 50];
    tx.objectStore('mastery').put({ courseId: course.id, skills: Object.fromEntries(done.map((l, i) => [l.id, { skillId: l.id, points: points[i % 8], firstTry: {}, lastPracticedAt: `${day(-1)}T16:00:00.000Z`, updatedAt: stamp }])), mistakes: [], updatedAt: stamp });
    tx.objectStore('progress').put({ courseId: course.id, courseVersion: 1, position: { lessonId: done.at(-1).id }, completedLessons: done.map((l) => l.id), answers: {}, videoOverrides: {}, lastOpened: `${day(-Math.round(share * 5))}T15:00:00.000Z` });
  }
  for (let i = 0; i < 24; i++) {
    const n = [55, 70, 0, 95, 60, 40, 85][i % 7];
    if (n || i < 3) tx.objectStore('activity').put({ day: day(-i), correct: Math.round((n || 45) / 5), lessons: i % 3 ? 1 : 2, xp: n || 45 });
  }
  // Paul Morphy's game at the opera, 1858.
  tx.objectStore('games').put({
    id: 'opera', botId: 'lena', color: 'w', startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', result: 'won', reason: 'mate', startedAt: stamp, finishedAt: stamp, rated: true,
    moves: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ')
  });
  await new Promise((done) => (tx.oncomplete = done));
  db.close();
}

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

async function open(theme, mode, phone) {
  const context = await browser.newContext({ viewport: phone ? { width: 393, height: 852 } : { width: 1360, height: 850 }, deviceScaleFactor: phone ? 2 : 1.5, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    localStorage.setItem('courseify.remindersLater', '1');
    // The same exercises every time, so a picture changes only when the app does.
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  });
  await context.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  const page = await context.newPage();
  await page.clock.setFixedTime(NOW);
  await page.goto(`${HOST}#/library`);
  await page.getByRole('heading', { name: 'Das Pflichtenheft verstehen' }).first().waitFor();
  await page.evaluate(fill, { theme, mode, now: NOW.toISOString() });
  await page.goto('about:blank');
  return page;
}
const go = async (page, path) => {
  await page.goto(HOST + '#/' + path);
  await page.locator('main').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
};
const scrollTo = (page, locator, room = 90) => locator.evaluate((el, room) => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - room), room);

/** The review runs the engine over the whole game first. */
async function reviewed(page) {
  await page.clock.resume();
  await go(page, 'play/review/opera');
  await page.getByRole('button', { name: 'Start review' }).waitFor({ timeout: 120_000 });
  await page.waitForTimeout(8000); // the achievement on top goes away by itself
}

/** The side chat with an answer written for this picture; nothing is sent anywhere. */
async function chat(page) {
  const answer = 'Think of water in a hose. The **voltage** is the pressure, the **current** is how much water flows, and the **resistance** is how narrow the hose is.\n\nHalf the resistance, twice the current:\n\n$$I = \\frac{U}{R} = \\frac{12\\,\\text{V}}{4\\,\\Omega} = 3\\,\\text{A}$$\n\nWith 2 Ω instead of 4 Ω it would be 6 A.';
  const events = [{ type: 'content_block_delta', delta: { type: 'text_delta', text: answer } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }];
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://api.anthropic.com/**', (route) => route.fulfill({ status: 200, headers, body: route.request().method() === 'OPTIONS' ? '' : events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') }));
  await go(page, 'course/elektrotechnik-grundlagen/m3-l3');
  await page.getByRole('button', { name: 'Ask a question', exact: true }).click();
  const panel = page.locator('.cf-ask');
  await panel.getByRole('button', { name: 'Set up a key' }).click();
  await panel.getByLabel('Your key for Claude').fill('sk-ant-made-up-for-the-picture');
  await panel.getByRole('button', { name: 'Save key' }).click();
  await panel.getByLabel('Your question').fill('Why is there more current when the resistance is smaller?');
  await panel.getByRole('button', { name: 'Send', exact: true }).click();
  await panel.locator('.cf-ask-ai .katex').first().waitFor();
  await page.locator('.toast-close').click();
  await page.mouse.move(700, 600);
  await page.waitForTimeout(500);
}

/** Pages whose best part comes further down. */
const TALL = ['desktop-calc', 'desktop-learn', 'desktop-calendar', 'desktop-plan', 'desktop-notes', 'desktop-courses'];

const SHOTS = {
  'desktop-home': ['board', 'dark', false, (p) => go(p, 'home')],
  'desktop-calendar': ['sea', 'light', false, (p) => go(p, 'calendar')],
  'desktop-plan': ['walnut', 'light', false, (p) => go(p, 'homework/plan/t1')],
  'desktop-lesson': ['sea', 'dark', false, async (p) => { await go(p, 'course/elektrotechnik-grundlagen/m3-l3'); }],
  'desktop-drill': ['marble', 'light', false, async (p) => {
    await go(p, 'drills/subnet');
    // Half solved: the mask and the network of the address in the task.
    const [, address, bits] = (await p.locator('main').innerText()).match(/(\d+\.\d+\.\d+\.\d+)\/(\d+)/);
    const mask = [0, 8, 16, 24].map((from) => 256 - 2 ** (8 - Math.min(8, Math.max(0, bits - from))));
    const values = [...mask, ...address.split('.').map((part, i) => part & mask[i])];
    const boxes = p.locator('main input[type=text]');
    for (const [i, value] of values.entries()) await boxes.nth(i).fill(String(value));
  }],
  'desktop-calc': ['clock', 'light', false, (p) => go(p, 'calc/curve')],
  'desktop-learn': ['rosewood', 'dark', false, (p) => go(p, 'my-cards/learn/Unit%204')],
  'desktop-notes': ['board', 'light', false, (p) => go(p, 'notes')],
  'desktop-courses': ['clock', 'dark', false, (p) => go(p, 'library')],
  'desktop-chat': ['board', 'dark', false, chat],
  'desktop-games': ['board', 'dark', false, (p) => go(p, 'games')],
  'desktop-chess-review': ['board', 'dark', false, reviewed],
  'phone-home': ['board', 'dark', true, (p) => go(p, 'home')],
  'phone-plan': ['walnut', 'dark', true, (p) => go(p, 'homework/plan/t1')],
  'phone-calendar': ['sea', 'light', true, (p) => go(p, 'calendar')],
  'phone-games': ['board', 'dark', true, async (p) => { await go(p, 'games'); await scrollTo(p, p.locator('.cf-arcade-cards').first(), 80); await p.waitForTimeout(200); }],
  'phone-lesson': ['rosewood', 'light', true, async (p) => {
    await go(p, 'course/elektrotechnik-grundlagen/m3-l3');
    await scrollTo(p, p.locator('.graph-block').first(), 80);
    await p.waitForTimeout(400);
  }]
};

const THEMES = [['board', 'dark'], ['sea', 'light'], ['walnut', 'dark'], ['marble', 'light'], ['clock', 'dark'], ['rosewood', 'light']];
const font = readFileSync(new URL('../node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2', import.meta.url)).toString('base64');
const phone = (png, extra = '') => `<img style="${extra}" src="data:image/png;base64,${png}">`;
const sheet = (width, height, css, body) => `<!doctype html><style>@font-face{font-family:H;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}*{box-sizing:border-box;margin:0}body{width:${width}px;height:${height}px;font-family:H,sans-serif;overflow:hidden}img{display:block}${css}</style>${body}`;

try {
  mkdirSync(OUT, { recursive: true });
  for (let i = 0; ; i++) {
    if (await fetch(HOST).then((r) => r.ok, () => false)) break;
    if (i > 40) throw new Error('The preview did not start. Run npm run build first.');
    await new Promise((done) => setTimeout(done, 250));
  }
  const jobs = Object.entries(SHOTS).filter(([name]) => only.length === 0 || only.includes(name)).map(([name, [theme, mode, small, steps]]) => async () => {
    const page = await open(theme, mode, small);
    if (TALL.includes(name)) await page.setViewportSize({ width: 1360, height: 1080 });
    await steps(page);
    await page.screenshot({ path: `${OUT}${name}.png` });
    await page.context().close();
    console.log(name);
  });
  const homes = [];
  let wide = '';
  if (only.length === 0 || only.includes('themes') || only.includes('banner')) {
    jobs.push(...THEMES.map(([theme, mode], i) => async () => {
      const page = await open(theme, mode, true);
      await go(page, 'home');
      if (i === 0) {
        await page.setViewportSize({ width: 1240, height: 860 });
        await page.waitForTimeout(500);
        wide = (await page.screenshot()).toString('base64');
        await page.setViewportSize({ width: 393, height: 852 });
        await page.waitForTimeout(500);
      }
      homes[i] = (await page.screenshot()).toString('base64');
      await page.context().close();
    }));
  }
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job();
  }));

  if (homes.length > 0) {
    const page = await browser.newPage({ viewport: { width: 1680, height: 1176 }, deviceScaleFactor: 1 });
    await page.setContent(sheet(1680, 1176, 'body{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,586px);gap:4px;background:#262522}div{overflow:hidden}img{width:100%}', homes.map((png) => `<div>${phone(png)}</div>`).join('')));
    await page.screenshot({ path: `${OUT}themes.png` });
    await page.setViewportSize({ width: 1600, height: 760 });
    await page.setContent(sheet(1600, 760, `
      body{position:relative;background:#302e2b;color:#fff}
            h1{position:absolute;left:84px;top:172px;font-size:112px;font-weight:750;letter-spacing:-0.045em;line-height:1;font-weight:800}
      i{position:absolute;left:88px;top:84px;width:64px;height:64px;border-radius:8px;background:conic-gradient(#ebecd0 25%,#739552 0 50%,#ebecd0 0 75%,#739552 0)}
      p{position:absolute;left:84px;top:334px;width:560px;font-size:34px;line-height:1.36;letter-spacing:-0.012em}
      p+p{top:556px;font-size:24px;color:#bab9b8;width:600px}
      img{position:absolute;object-fit:cover;object-position:top left}
      .wide{left:760px;top:84px;width:1010px;height:700px;border:2px solid #45423e;border-radius:10px}
      .small{left:730px;top:258px;width:236px;height:495px;border:7px solid #141311;border-radius:26px}`,
      `<i></i><h1>Courseify</h1><p>Your timetable, tests and homework in one place, with a plan for every evening and courses to learn from.</p><p>Free, works offline, English and German.</p><img class="wide" src="data:image/png;base64,${wide}"><img class="small" src="data:image/png;base64,${homes[1]}">`));
    await page.waitForTimeout(300);
    await page.screenshot({ path: new URL('../docs/banner.png', import.meta.url).pathname });
    console.log('themes, banner');
  }
} finally {
  await browser.close();
  server.kill();
}
