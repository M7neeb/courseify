import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALL_KINDS,
  DEFAULT_KINDS,
  PRESETS,
  applyPreset,
  checkPrompt,
  courseIdFor,
  defaultSettings,
  finalExamPrompt,
  fixPrompt,
  normalizeSettings,
  outlinePrompt,
  singlePrompt,
  toolTipKeys,
  unitPrompt,
  unitStatus,
  upgradePrompt,
  type PromptSettings
} from './promptBuilder.ts';
import { analyzeImport, applyModule } from './import.ts';
import en from '../i18n/en.json' with { type: 'json' };
import type { Course } from './types.ts';

const schema = readFileSync(new URL('../prompts/schema.md', import.meta.url), 'utf8');
const sample = JSON.parse(readFileSync(new URL('../../examples/sample-course.json', import.meta.url), 'utf8')) as Course;

function settings(patch: Partial<PromptSettings> = {}): PromptSettings {
  return { ...defaultSettings(), topic: 'Subnetting', subject: 'IT', ...patch };
}

test('course ids are stable slugs that the validator accepts', () => {
  assert.equal(courseIdFor('Netzwerke & Subnetting'), 'netzwerke-subnetting');
  assert.equal(courseIdFor('Übungen zur Größe'), 'uebungen-zur-groesse');
  assert.equal(courseIdFor('  '), 'course');
  assert.match(courseIdFor('x'.repeat(80)), /^[a-z0-9-]{1,48}$/);
});

test('the outline prompt asks for an importable outline with the fixed id', () => {
  const s = settings();
  const prompt = outlinePrompt(s);
  assert.ok(prompt.includes('"id": "subnetting"'));
  assert.ok(prompt.includes('"blocks": []'));
  assert.ok(prompt.includes('```json'));
  assert.ok(!prompt.includes('{{'), 'no unfilled placeholders');
  // A reply in exactly the shape the prompt describes imports as a course.
  const reply = {
    schemaVersion: 2,
    id: courseIdFor(s.topic),
    title: 'Subnetting',
    subject: 'IT',
    language: 'de',
    languages: ['de', 'en'],
    modules: [{ id: 'm1', title: 'Basics', summary: 'IPv4 basics.', lessons: [{ id: 'm1-l1', title: 'Bits', goal: 'Convert to binary.', blocks: [] }] }]
  };
  const analysis = analyzeImport('```json\n' + JSON.stringify(reply) + '\n```');
  assert.equal(analysis.kind, 'course');
});

test('the unit prompt carries the outline, the unit ids and the import wrapper', () => {
  const prompt = unitPrompt(settings(), sample, 'm1', schema);
  assert.ok(prompt.includes(`"courseId": "${sample.id}"`));
  assert.ok(prompt.includes('"id": "m1-test"'));
  assert.ok(prompt.includes(sample.modules[0]!.title));
  assert.ok(prompt.includes('"skillId"'));
  assert.ok(prompt.includes('QUESTION KINDS'), 'the schema is included');
  assert.equal(unitPrompt(settings(), sample, 'missing', schema), '');
});

test('every setting that matters changes the prompt', () => {
  const base = unitPrompt(settings(), sample, 'm1', schema);
  const changes: Partial<PromptSettings>[] = [
    { languageMode: 'single' },
    { primaryLanguage: 'en', secondLanguage: 'de' },
    { termsLanguage: 'english' },
    { depth: 'thorough' },
    { threeLevels: false },
    { questionsPerLesson: 9 },
    { testQuestions: 17 },
    { kinds: ['multiple-choice', 'true-false'] },
    { difficulty: 'gentle' },
    { progressiveHints: false },
    { variants: false },
    { examOperators: false },
    { sourceMode: 'none' },
    { strictness: 'only' },
    { citeSources: false },
    { tone: 'very casual' },
    { extraInstructions: 'Always use IPv4 examples from a school network.' },
    { priorKnowledge: 'binary numbers' },
    { examDetails: '90 minutes, written' },
    { level: 'advanced' }
  ];
  for (const change of changes) {
    assert.notEqual(unitPrompt(settings(change), sample, 'm1', schema), base, `no effect: ${JSON.stringify(change)}`);
  }
  for (const key of Object.keys(defaultSettings().extras) as (keyof PromptSettings['extras'])[]) {
    const flipped = settings({ extras: { ...defaultSettings().extras, [key]: !defaultSettings().extras[key] } });
    assert.notEqual(unitPrompt(flipped, sample, 'm1', schema), base, `extra ${key} has no effect`);
  }
});

test('single-language prompts do not ask for i18n; bilingual ones do', () => {
  const single = unitPrompt(settings({ languageMode: 'single', primaryLanguage: 'fr' }), sample, 'm1', schema);
  assert.ok(single.includes('Do not add "i18n" objects'));
  assert.ok(single.includes('French'));
  const both = unitPrompt(settings(), sample, 'm1', schema);
  assert.ok(both.includes('BOTH German ("de") and English ("en")'));
});

test('the question rules carry the grading and item-writing constraints', () => {
  const prompt = unitPrompt(settings(), sample, 'm1', schema);
  for (const phrase of ['exact match', 'all of the above', 'misconceptions', 'variantGroup', 'Operatoren', 'hints']) {
    assert.ok(prompt.includes(phrase), `missing: ${phrase}`);
  }
});

test('pasted material goes into the prompt; attached material is referenced', () => {
  const pasted = outlinePrompt(settings({ sourceMode: 'pasted', material: 'Subnetting handout text' }));
  assert.ok(pasted.includes('<material>\nSubnetting handout text\n</material>'));
  const attached = outlinePrompt(settings({ sourceMode: 'attached' }));
  assert.ok(attached.includes('attached to this message'));
  const none = outlinePrompt(settings({ sourceMode: 'none' }));
  assert.ok(!none.includes('<material>'));
});

test('the final exam and one-reply prompts have the right wrappers', () => {
  const exam = finalExamPrompt(settings({ finalExamQuestions: 23 }), sample, schema);
  assert.ok(exam.includes('"finalExam": {"id": "final-exam"'));
  assert.ok(exam.includes('23'));
  const single = singlePrompt(settings({ finalExam: false }), schema);
  assert.ok(single.includes('No final exam.'));
  assert.ok(single.includes('"id": "subnetting"'));
});

test('the fix prompt contains the errors and the JSON', () => {
  const prompt = fixPrompt('modules[0].title: required text.', '{"x":1}');
  assert.ok(prompt.includes('modules[0].title: required text.'));
  assert.ok(prompt.endsWith('{"x":1}'));
});

test('presets apply on top of the current settings and keep untouched fields', () => {
  const s = applyPreset(settings({ topic: 'Python' }), 'programming');
  assert.equal(s.preset, 'programming');
  assert.equal(s.topic, 'Python');
  assert.equal(s.extras.code, true);
  assert.equal(applyPreset(s, 'custom').extras.code, true);
  for (const name of Object.keys(PRESETS)) assert.ok(applyPreset(settings(), name as keyof typeof PRESETS).preset === name);
});

test('saved settings are restored safely', () => {
  const restored = normalizeSettings({ topic: 'X', questionsPerLesson: 'many', kinds: ['matching', 'bogus'], extras: { code: true, nope: 1 } });
  assert.equal(restored.topic, 'X');
  assert.equal(restored.questionsPerLesson, defaultSettings().questionsPerLesson);
  assert.deepEqual(restored.kinds, ['matching']);
  assert.equal(restored.extras.code, true);
  assert.deepEqual(normalizeSettings(null), defaultSettings());
  assert.deepEqual(normalizeSettings({ kinds: [] }).kinds, DEFAULT_KINDS);
  // A choice an older version offered, and sizes no input would allow, fall back too.
  const odd = normalizeSettings({ difficulty: 'hard', level: 'expert', tool: 'other', modules: 0, lessonsPerModule: 99, testQuestions: Number.NaN, finalExamQuestions: 12.5 });
  assert.equal(odd.difficulty, defaultSettings().difficulty);
  assert.equal(odd.level, defaultSettings().level);
  assert.equal(odd.tool, 'other');
  assert.equal(odd.modules, 1);
  assert.equal(odd.lessonsPerModule, 8);
  assert.equal(odd.testQuestions, defaultSettings().testQuestions);
  assert.equal(odd.finalExamQuestions, 13);
  // Picture questions need drawn diagrams, so a new course only gets them when asked for.
  assert.ok(ALL_KINDS.includes('hotspot') && !DEFAULT_KINDS.includes('hotspot'));
});

test('unit status tells written units from outline-only ones', () => {
  const outline: Course = structuredClone(sample);
  outline.modules[0]!.lessons = outline.modules[0]!.lessons.map((l) => ({ ...l, blocks: [] }));
  assert.deepEqual(unitStatus(sample).map((u) => u.written), [true]);
  assert.deepEqual(unitStatus(outline).map((u) => u.written), [false]);
});

test('every tool tip key exists in the English text file', () => {
  for (const tool of ['chatgpt', 'claude', 'gemini', 'deepseek', 'other'] as const) {
    for (const key of toolTipKeys(tool)) assert.ok(key in en, `missing i18n key ${key}`);
  }
});

test('lessons ask for warm-up guesses, further reading and misconception-first distractors', () => {
  const prompt = unitPrompt(settings(), sample, 'm1', schema);
  assert.ok(prompt.includes('guesses BEFORE reading'));
  assert.ok(prompt.includes('Read more'));
  assert.ok(prompt.includes('first solve it yourself'));
  assert.ok(prompt.includes('find the mistake'));
  const off = unitPrompt(settings({ extras: { ...defaultSettings().extras, warmup: false, reading: false } }), sample, 'm1', schema);
  assert.ok(!off.includes('guesses BEFORE reading'));
  assert.ok(!off.includes('Read more'));
});

test('old saved builder settings get the new lesson extras switched on', () => {
  const old = normalizeSettings({ extras: { examples: false } });
  assert.equal(old.extras.examples, false);
  assert.equal(old.extras.warmup, true);
  assert.equal(old.extras.reading, true);
});

test('the check prompt carries the unit in its import shape and the reply round-trips', () => {
  const prompt = checkPrompt(sample, 'm1');
  assert.ok(prompt.includes('Solve the question yourself first'));
  const json = prompt.slice(prompt.lastIndexOf('```json') + 7, prompt.lastIndexOf('```'));
  const payload = JSON.parse(json);
  assert.equal(payload.courseId, sample.id);
  assert.equal(payload.module.id, 'm1');
  assert.equal(analyzeImport('```json\n' + json + '\n```').kind, 'module');
  assert.equal(checkPrompt(sample, 'nope'), '');
});

test('the chess preset asks for boards and puzzles, and other courses never get them', () => {
  const chess = singlePrompt(applyPreset(settings({ topic: 'Chess tactics', subject: 'Chess' }), 'chess'), schema);
  assert.ok(chess.includes('CHESS (chess courses only)'));
  assert.ok(chess.includes('"kind": "chess"'));
  assert.ok(chess.includes('chess (a puzzle on a board'));
  assert.ok(chess.includes('"mode": "show"'));
  const plain = singlePrompt(settings(), schema);
  assert.ok(!plain.includes('CHESS (chess courses only)'));
  assert.ok(!plain.includes('chess (a puzzle'));
  assert.ok(!ALL_KINDS.includes('chess'));
  assert.equal(normalizeSettings({ extras: { chess: true } }).extras.chess, true);
});

test('the IT and maths presets ask for drill and graph blocks; other courses do not get them', () => {
  for (const preset of ['it', 'maths'] as const) {
    const out = singlePrompt(applyPreset(settings({ topic: 'Subnetting', subject: 'Networks' }), preset), schema);
    assert.ok(out.includes('PRACTICE BLOCKS'), preset);
    assert.ok(out.includes('"type": "drill"') && out.includes('subnet-network') && out.includes('"type": "graph"'), preset);
    assert.ok(out.includes('add a "drill" block right after the worked example'), preset);
  }
  const plain = singlePrompt(settings({ topic: 'History of Rome' }), schema);
  assert.ok(!plain.includes('PRACTICE BLOCKS'));
  assert.equal(normalizeSettings({ extras: { practice: true } }).extras.practice, true);
  assert.equal(normalizeSettings({}).extras.practice, false);
});

test('trace, SQL and command-line questions are offered, off by default, and bring their own schema part', () => {
  for (const kind of ['trace', 'sql', 'shell', 'comma'] as const) {
    assert.ok(ALL_KINDS.includes(kind), kind);
    assert.ok(!DEFAULT_KINDS.includes(kind), kind);
  }
  const plain = singlePrompt(settings(), schema);
  for (const part of ['TRACE (trace table', 'SQL (query questions', 'SHELL (practice terminal', 'COMMA (punctuation']) assert.ok(!plain.includes(part), part);

  const all = singlePrompt(settings({ kinds: [...DEFAULT_KINDS, 'trace', 'sql', 'shell'] }), schema);
  assert.ok(all.includes('TRACE (trace table') && all.includes('"kind": "trace"') && all.includes('"blanks"'));
  assert.ok(all.includes('SQL (query questions') && all.includes('"kind": "sql"') && all.includes('"setup"'));
  assert.ok(all.includes('SHELL (practice terminal') && all.includes('"kind": "shell"') && all.includes('mkdir (-p)'));
  assert.ok(!all.includes('hand-written courses only'));

  // A builder that only offers SQL gets only the SQL part.
  const sqlOnly = unitPrompt(settings({ kinds: ['multiple-choice', 'sql'] }), sample, sample.modules[0].id, schema);
  assert.ok(sqlOnly.includes('SQL (query questions') && !sqlOnly.includes('SHELL (practice terminal'));
  assert.equal(normalizeSettings({ kinds: ['sql', 'nonsense'] }).kinds.join(), 'sql');
});

test('the examples in the trace, SQL and shell schema parts pass the importer', async () => {
  const { validateCourse } = await import('./validate.ts');
  const prompt = singlePrompt(settings({ kinds: ['trace', 'sql', 'shell', 'comma'] }), schema);
  const questions = ['trace', 'sql', 'shell', 'comma'].map((kind) => {
    const line = prompt.split('\n').find((l) => l.includes(`"kind": "${kind}"`))!;
    return JSON.parse(line.slice(line.indexOf('{')));
  });
  const course = { schemaVersion: 2, id: 'x', title: 'x', modules: [{ id: 'm1', title: 'm', lessons: [{ id: 'm1-l1', title: 'l', blocks: [{ id: 'b', type: 'quiz', questions }] }] }] };
  assert.deepEqual(validateCourse(course).errors, []);
});

test('the shell example\'s answer really reaches its goal in the practice terminal', async () => {
  const { createShell, goalMet, runShell } = await import('./shell.ts');
  const prompt = singlePrompt(settings({ kinds: ['shell'] }), schema);
  const line = prompt.split('\n').find((l) => l.includes('"kind": "shell"'))!;
  const q = JSON.parse(line.slice(line.indexOf('{')));
  const state = createShell(q.fs, q.cwd);
  runShell(state, q.answer);
  assert.ok(goalMet(q.goal, state));
});

test('the programming preset asks for trace tables', () => {
  const out = singlePrompt(applyPreset(settings({ topic: 'Python loops' }), 'programming'), schema);
  assert.ok(out.includes('TRACE (trace table'));
});

test('the SQL example\'s model answer returns the Berlin rows from its own practice database', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const initSqlJs = require('sql.js') as () => Promise<{ Database: new () => { run(sql: string): void; exec(sql: string): { values: unknown[][] }[] } }>;
  const SQL = await initSqlJs();
  const prompt = singlePrompt(settings({ kinds: ['sql'] }), schema);
  const line = prompt.split('\n').find((l) => l.includes('"kind": "sql"'))!;
  const q = JSON.parse(line.slice(line.indexOf('{')));
  const db = new SQL.Database();
  db.run(q.setup);
  assert.deepEqual(db.exec(q.answer)[0].values, [['Ana', 'Berlin'], ['Cem', 'Berlin']]);
});

test('exam courses are told how to add attachments; other courses are not', () => {
  assert.ok(unitPrompt(settings({ purpose: 'exam' }), sample, 'm1', schema).includes('never copy real exam papers'));
  assert.ok(!unitPrompt(settings({ purpose: 'understand' }), sample, 'm1', schema).includes('never copy real exam papers'));
});

test('lessons open with a problem, ask for self-explanation and look back at earlier lessons', () => {
  const prompt = unitPrompt(settings(), sample, sample.modules[0]!.id, schema);
  assert.match(prompt, /Open with a concrete problem, puzzle or everyday question/);
  assert.match(prompt, /\*\*Your turn to explain:\*\*/);
  assert.match(prompt, /one question of every lesson quiz looks back/);
  assert.match(prompt, /"skillId" set to that earlier lesson's id/);
  assert.match(prompt, /every lesson quiz has one look-back question/);
  // Too few questions to spare one for looking back: no rule, no check.
  const tiny = unitPrompt(settings({ questionsPerLesson: 2 }), sample, sample.modules[0]!.id, schema);
  assert.doesNotMatch(tiny, /looks back/);
  assert.doesNotMatch(tiny, /look-back question/);
});

test('each explanation style changes how the lessons are written', () => {
  const texts = (['steps', 'examples', 'visual', 'questions'] as const).map((style) => unitPrompt(settings({ style }), sample, sample.modules[0]!.id, schema));
  assert.match(texts[0]!, /Explain step by step/);
  assert.match(texts[1]!, /Examples first/);
  assert.match(texts[2]!, /Drawing first/);
  assert.match(texts[3]!, /Question-led/);
  assert.equal(new Set(texts).size, 4);
  // A drawing-led course gets the diagram rule even with the diagram extra off.
  const visual = unitPrompt(settings({ style: 'visual', extras: { ...defaultSettings().extras, diagrams: false } }), sample, sample.modules[0]!.id, schema);
  assert.match(visual, /add a "diagram" block you draw yourself as SVG/);
});

test('diagrams, pictures and videos are asked for in a way the app can check', () => {
  const on = unitPrompt(settings({ extras: { ...defaultSettings().extras, diagrams: true, images: true, videos: true } }), sample, sample.modules[0]!.id, schema);
  assert.match(on, /"diagram" block you draw yourself as SVG/);
  assert.match(on, /the palette words for colours/);
  assert.match(on, /Wikimedia Commons/);
  assert.match(on, /"searchTerm" for YouTube/);
  assert.doesNotMatch(on, /CrashCourse/, 'no more channel names that invite made-up links');
  assert.match(on, /Every "diagram" and "image" has an "alt"/);
  // The schema the prompt carries documents the diagram block and the video search.
  assert.match(on, /"type": "diagram", "svg"/);
  assert.match(on, /"type": "video", "searchTerm"/);

  const off = unitPrompt(settings({ extras: { ...defaultSettings().extras, diagrams: false, images: false, videos: false } }), sample, sample.modules[0]!.id, schema);
  assert.doesNotMatch(off, /add a "diagram" block/);
  assert.match(off, /```mermaid/);
  assert.match(off, /No "video" blocks/);
});

test('the review prompt checks diagrams, alt text and video links', () => {
  const prompt = checkPrompt(sample, sample.modules[0]!.id);
  assert.match(prompt, /Does every "diagram" show what the text says/);
  assert.match(prompt, /may keep its "searchTerm" instead of a "url"/);
});

test('the explanation style survives saving and presets set a sensible one', () => {
  assert.equal(defaultSettings().style, 'steps');
  assert.equal(normalizeSettings({ style: 'visual' }).style, 'visual');
  assert.equal(normalizeSettings({ style: 'shouting' }).style, 'steps');
  // Settings saved before the style existed still load.
  assert.equal(normalizeSettings({ topic: 'x', extras: { images: true } }).style, 'steps');
  assert.equal(normalizeSettings({ extras: {} }).extras.diagrams, true);
  assert.equal(applyPreset(defaultSettings(), 'maths').style, 'examples');
  assert.equal(applyPreset(defaultSettings(), 'understand').style, 'questions');
  assert.equal(applyPreset(defaultSettings(), 'chess').extras.diagrams, false);
});

test('a lesson written to the new prompt imports, look-back question and diagram included', () => {
  const course = {
    schemaVersion: 2,
    id: 'photo',
    title: 'Photosynthesis',
    modules: [
      {
        id: 'm1',
        title: 'Plants',
        lessons: [
          { id: 'm1-l1', title: 'Inputs', blocks: [{ id: 'm1-l1-b1', type: 'quiz', questions: [{ id: 'q-m1-l1-1', kind: 'true-false', prompt: 'Plants need light.', answer: true, explanation: 'x', hint: 'y' }] }] },
          {
            id: 'm1-l2',
            title: 'Chloroplast',
            blocks: [
              { id: 'm1-l2-b1', type: 'diagram', svg: '<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10" fill="soft" stroke="ink"/></svg>', alt: 'A chloroplast' },
              { id: 'm1-l2-b2', type: 'video', searchTerm: 'light reactions animation', title: 'An animation of the light reactions' },
              { id: 'm1-l2-b3', type: 'quiz', questions: [{ id: 'q-m1-l2-1', kind: 'true-false', prompt: 'Plants give off oxygen.', answer: true, skillId: 'm1-l1', explanation: 'x', hint: 'y' }] }
            ]
          }
        ]
      }
    ]
  };
  const result = analyzeImport(JSON.stringify(course));
  assert.equal(result.kind, 'course', JSON.stringify(result));
});

test('the improve prompt hands over the unit, keeps every id and round-trips through the importer', () => {
  const s = defaultSettings();
  const unit = sample.modules[0]!;
  const prompt = upgradePrompt(s, sample, unit.id, schema);
  assert.ok(prompt.includes('Keep EVERY existing id exactly as it is'));
  assert.ok(prompt.includes('"diagram" block'));
  assert.ok(prompt.includes('**Your turn to explain:**'));
  assert.ok(prompt.includes('"searchTerm"'));
  assert.ok(prompt.includes('look-back question'));
  assert.ok(prompt.includes(schema.trim().slice(0, 80)), 'the schema goes with it');
  const json = prompt.slice(prompt.lastIndexOf('```json') + 7, prompt.lastIndexOf('```'));
  const payload = JSON.parse(json);
  assert.equal(payload.courseId, sample.id);
  assert.deepEqual(payload.module, unit);
  const analysis = analyzeImport('```json\n' + json + '\n```');
  assert.equal(analysis.kind, 'module');
  // Importing the reply replaces the unit in place: same lessons, same place in the course.
  const merged = applyModule(sample, (analysis as { module: typeof unit }).module);
  assert.ok(merged.ok);
  assert.deepEqual(merged.course!.modules.map((m) => m.id), sample.modules.map((m) => m.id));
  assert.deepEqual(merged.course!.modules[0]!.lessons.map((l) => l.id), unit.lessons.map((l) => l.id));
});

test('the improve prompt follows the builder settings and skips units with nothing written', () => {
  const s = defaultSettings();
  const off = { ...s, style: 'steps' as const, questionsPerLesson: 2, extras: { ...s.extras, diagrams: false, videos: false, examples: false, warmup: false } };
  const prompt = upgradePrompt(off, sample, sample.modules[0]!.id, schema);
  assert.ok(!prompt.includes('draw yourself as SVG'));
  assert.ok(!prompt.includes('Your turn to explain'));
  assert.ok(!prompt.includes('look-back question'));
  assert.ok(!prompt.includes('"pretest": true at the very start'));
  assert.ok(prompt.includes('Remove "video" blocks'));
  const empty: Course = { ...sample, modules: [{ id: 'm9', title: 'Empty', lessons: [{ id: 'm9-l1', title: 'x', blocks: [] }] }] };
  assert.equal(upgradePrompt(s, empty, 'm9', schema), '');
  assert.equal(upgradePrompt(s, sample, 'nope', schema), '');
  const withGlossary: Course = { ...sample, modules: sample.modules.map((m, i) => (i === 0 ? { ...m, glossary: [{ term: 'x', definition: 'y' }] } : m)) };
  assert.ok(!upgradePrompt(s, withGlossary, sample.modules[0]!.id, schema).includes('has no "glossary" yet'));
});
