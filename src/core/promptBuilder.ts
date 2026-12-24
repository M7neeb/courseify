// The course-prompt generator (M3). Turns the Create screen's settings into the prompts a chat assistant
// needs to write a course this app can import: an outline first, then one prompt per unit, then
// the final exam (or everything in one reply for small courses), plus a repair prompt.
//
// Pure functions only: no DOM, no storage. The wording encodes what the research found works for
// learning (retrieval practice, worked examples, misconceptions, interleaving) and for writing good
// questions (plausible distractors, no "all of the above", answers the app's exact-match grader can
// check).

import type { Course, QuestionKind } from './types.ts';
import { DRILLS } from './drills.ts';

// ---------- settings ----------

export type Preset = 'exam' | 'programming' | 'it' | 'maths' | 'understand' | 'chess' | 'refresher' | 'deep-dive' | 'custom';
export type Purpose = 'exam' | 'understand' | 'skill' | 'interest';
export type Level = 'beginner' | 'some' | 'intermediate' | 'advanced';
export type SourceMode = 'none' | 'pasted' | 'attached';
export type Strictness = 'only' | 'mainly';
export type LanguageMode = 'single' | 'bilingual';
export type TermsLanguage = 'primary' | 'both' | 'english';
export type Depth = 'short' | 'standard' | 'thorough';
/** How lessons explain: step by step, from examples, from a drawing, or by questions. */
export type ExplainStyle = 'steps' | 'examples' | 'visual' | 'questions';
export type Generation = 'stepwise' | 'single';
export type Difficulty = 'gentle' | 'moderate' | 'challenging' | 'mixed' | 'exam';
export type ChatTool = 'chatgpt' | 'claude' | 'gemini' | 'deepseek' | 'other';

export interface Extras {
  examples: boolean;
  analogies: boolean;
  mistakes: boolean;
  examTips: boolean;
  summaries: boolean;
  flashcards: boolean;
  /** Drawings the writer makes as SVG, in the theme's colours, where structure matters. */
  diagrams: boolean;
  images: boolean;
  videos: boolean;
  code: boolean;
  /** Two guess-first warm-up questions at the start of every lesson. */
  warmup: boolean;
  /** A "Read more" note with 1-2 real references at the end of every lesson. */
  reading: boolean;
  /** One quick check-in question in the middle of longer lessons. */
  checkins: boolean;
  /** A chess course: boards with worked examples, puzzles and positions to play out. */
  chess: boolean;
  /** Generated practice sets (drills) and graphs with sliders, for IT, maths and technical courses. */
  practice: boolean;
}

export interface PromptSettings {
  preset: Preset;
  topic: string;
  subject: string;
  level: Level;
  priorKnowledge: string;
  purpose: Purpose;
  examDetails: string;
  context: string;
  sourceMode: SourceMode;
  material: string;
  strictness: Strictness;
  citeSources: boolean;
  languageMode: LanguageMode;
  primaryLanguage: string;
  secondLanguage: string;
  termsLanguage: TermsLanguage;
  autoSize: boolean;
  modules: number;
  lessonsPerModule: number;
  depth: Depth;
  style: ExplainStyle;
  threeLevels: boolean;
  generation: Generation;
  questionsPerLesson: number;
  testQuestions: number;
  finalExam: boolean;
  finalExamQuestions: number;
  kinds: QuestionKind[];
  difficulty: Difficulty;
  progressiveHints: boolean;
  variants: boolean;
  examOperators: boolean;
  extras: Extras;
  tone: string;
  extraInstructions: string;
  tool: ChatTool;
}

export const ALL_KINDS: QuestionKind[] = [
  'multiple-choice',
  'true-false',
  'short-answer',
  'fill-blank',
  'numeric',
  'multi-select',
  'matching',
  'ordering',
  'written',
  'hotspot',
  'code',
  'trace',
  'sql',
  'shell',
  'comma'
];

/**
 * Kinds every new course offers by default. The rest fit only some subjects (a diagram to tap, a
 * program, a database, a terminal), so they are opt-in.
 */
const OPT_IN_KINDS: QuestionKind[] = ['hotspot', 'code', 'trace', 'sql', 'shell', 'comma'];
export const DEFAULT_KINDS: QuestionKind[] = ALL_KINDS.filter((k) => !OPT_IN_KINDS.includes(k));

/** Languages offered for a single-language course. The in-lesson switch only covers de and en. */
export const LANGUAGES: Record<string, string> = {
  de: 'German',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  it: 'Italian',
  tr: 'Turkish',
  pl: 'Polish',
  ru: 'Russian',
  uk: 'Ukrainian',
  ar: 'Arabic'
};

export const BILINGUAL_LANGUAGES = ['de', 'en'] as const;

export function languageName(code: string): string {
  return LANGUAGES[code] ?? code;
}

export function defaultSettings(): PromptSettings {
  return {
    preset: 'exam',
    topic: '',
    subject: '',
    level: 'beginner',
    priorKnowledge: '',
    purpose: 'exam',
    examDetails: '',
    context: '',
    sourceMode: 'pasted',
    material: '',
    strictness: 'mainly',
    citeSources: true,
    languageMode: 'bilingual',
    primaryLanguage: 'de',
    secondLanguage: 'en',
    termsLanguage: 'both',
    autoSize: true,
    modules: 4,
    lessonsPerModule: 4,
    depth: 'standard',
    style: 'steps',
    threeLevels: true,
    generation: 'stepwise',
    questionsPerLesson: 5,
    testQuestions: 10,
    finalExam: true,
    finalExamQuestions: 20,
    kinds: [...DEFAULT_KINDS],
    difficulty: 'exam',
    progressiveHints: true,
    variants: true,
    examOperators: true,
    extras: {
      examples: true,
      analogies: true,
      mistakes: true,
      examTips: true,
      summaries: true,
      flashcards: true,
      diagrams: true,
      images: true,
      videos: false,
      code: false,
      warmup: true,
      reading: true,
      checkins: true,
      chess: false,
      practice: false
    },
    tone: '',
    extraInstructions: '',
    tool: 'chatgpt'
  };
}

/** What each preset changes. Anything not listed keeps its current value. */
type PresetPatch = Partial<Omit<PromptSettings, 'extras'>> & { extras?: Partial<Extras> };

export const PRESETS: Record<Exclude<Preset, 'custom'>, PresetPatch> = {
  exam: {
    purpose: 'exam',
    sourceMode: 'pasted',
    strictness: 'mainly',
    citeSources: true,
    difficulty: 'exam',
    examOperators: true,
    finalExam: true,
    variants: true,
    extras: { examTips: true, mistakes: true, examples: true, code: false }
  },
  programming: {
    purpose: 'skill',
    sourceMode: 'none',
    difficulty: 'mixed',
    examOperators: false,
    depth: 'standard',
    kinds: ['code', 'trace', 'multiple-choice', 'true-false', 'short-answer', 'fill-blank', 'numeric', 'multi-select', 'ordering'],
    extras: { code: true, examples: true, mistakes: true, examTips: false, images: false, videos: true }
  },
  it: {
    purpose: 'skill',
    sourceMode: 'none',
    difficulty: 'mixed',
    examOperators: false,
    kinds: ['numeric', 'multiple-choice', 'short-answer', 'fill-blank', 'multi-select', 'matching', 'ordering', 'true-false'],
    extras: { practice: true, examples: true, mistakes: true, flashcards: true, code: false, chess: false, images: true }
  },
  maths: {
    purpose: 'understand',
    sourceMode: 'none',
    difficulty: 'mixed',
    examOperators: false,
    threeLevels: true,
    kinds: ['numeric', 'multiple-choice', 'written', 'fill-blank', 'ordering', 'true-false'],
    style: 'examples',
    extras: { practice: true, examples: true, mistakes: true, analogies: true, code: false, chess: false, flashcards: false, diagrams: true }
  },
  chess: {
    purpose: 'skill',
    sourceMode: 'none',
    difficulty: 'mixed',
    examOperators: false,
    threeLevels: false,
    kinds: ['multiple-choice', 'true-false'],
    extras: { chess: true, code: false, diagrams: false, images: false, videos: false, flashcards: false, examTips: false, examples: false, analogies: false }
  },
  understand: {
    purpose: 'understand',
    sourceMode: 'none',
    difficulty: 'moderate',
    examOperators: false,
    threeLevels: true,
    style: 'questions',
    extras: { analogies: true, examples: true, mistakes: true, examTips: false, diagrams: true, images: true }
  },
  refresher: {
    purpose: 'understand',
    autoSize: false,
    modules: 2,
    lessonsPerModule: 3,
    depth: 'short',
    threeLevels: false,
    generation: 'single',
    questionsPerLesson: 4,
    testQuestions: 6,
    finalExam: false,
    difficulty: 'mixed',
    style: 'steps',
    extras: { flashcards: true, summaries: true, diagrams: false, images: false, videos: false, examTips: false }
  },
  'deep-dive': {
    purpose: 'understand',
    autoSize: false,
    modules: 7,
    lessonsPerModule: 5,
    depth: 'thorough',
    threeLevels: true,
    generation: 'stepwise',
    questionsPerLesson: 6,
    testQuestions: 12,
    finalExam: true,
    finalExamQuestions: 25,
    difficulty: 'mixed',
    extras: { examples: true, analogies: true, mistakes: true, summaries: true, flashcards: true }
  }
};

/** Settings with a preset applied on top. 'custom' leaves everything as it is. */
export function applyPreset(settings: PromptSettings, preset: Preset): PromptSettings {
  if (preset === 'custom') return { ...settings, preset };
  const { extras, ...rest } = PRESETS[preset];
  return { ...settings, ...rest, preset, extras: { ...settings.extras, ...(extras ?? {}) } };
}

// What each choice and number field may hold; the number ranges match the builder's inputs.
const CHOICES: Partial<Record<keyof PromptSettings, readonly string[]>> = {
  preset: ['exam', 'programming', 'it', 'maths', 'understand', 'chess', 'refresher', 'deep-dive', 'custom'],
  purpose: ['exam', 'understand', 'skill', 'interest'],
  level: ['beginner', 'some', 'intermediate', 'advanced'],
  sourceMode: ['none', 'pasted', 'attached'],
  strictness: ['only', 'mainly'],
  languageMode: ['single', 'bilingual'],
  termsLanguage: ['primary', 'both', 'english'],
  depth: ['short', 'standard', 'thorough'],
  style: ['steps', 'examples', 'visual', 'questions'],
  generation: ['stepwise', 'single'],
  difficulty: ['gentle', 'moderate', 'challenging', 'mixed', 'exam'],
  tool: ['chatgpt', 'claude', 'gemini', 'deepseek', 'other']
};
const RANGES: Partial<Record<keyof PromptSettings, [number, number]>> = {
  modules: [1, 15],
  lessonsPerModule: [1, 8],
  questionsPerLesson: [2, 12],
  testQuestions: [3, 25],
  finalExamQuestions: [5, 40]
};

/** Restores saved settings: unknown, wrong-typed or out-of-range fields fall back to the defaults. */
export function normalizeSettings(raw: unknown): PromptSettings {
  const base = defaultSettings();
  if (typeof raw !== 'object' || raw === null) return base;
  const r = raw as Record<string, unknown>;
  const out: Record<string, unknown> = { ...base };
  for (const key of Object.keys(base) as (keyof PromptSettings)[]) {
    const value = r[key];
    const fallback = base[key];
    if (key === 'extras') {
      const extras = { ...base.extras };
      if (typeof value === 'object' && value !== null) {
        for (const k of Object.keys(extras) as (keyof Extras)[]) {
          const v = (value as Record<string, unknown>)[k];
          if (typeof v === 'boolean') extras[k] = v;
        }
      }
      out.extras = extras;
    } else if (key === 'kinds') {
      const kinds = Array.isArray(value) ? value.filter((k): k is QuestionKind => ALL_KINDS.includes(k as QuestionKind)) : [];
      out.kinds = kinds.length > 0 ? kinds : base.kinds;
    } else if (CHOICES[key]) {
      if (typeof value === 'string' && CHOICES[key]!.includes(value)) out[key] = value;
    } else if (RANGES[key]) {
      const [min, max] = RANGES[key]!;
      if (typeof value === 'number' && Number.isFinite(value)) out[key] = Math.min(max, Math.max(min, Math.round(value)));
    } else if (typeof value === typeof fallback) {
      out[key] = value;
    }
  }
  return out as unknown as PromptSettings;
}

// ---------- ids ----------

const TRANSLIT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', Ä: 'ae', Ö: 'oe', Ü: 'ue' };

/** A stable course id from the topic: "Netzwerke & Subnetting" -> "netzwerke-subnetting". */
export function courseIdFor(topic: string): string {
  const slug = topic
    .replace(/[äöüßÄÖÜ]/g, (c) => TRANSLIT[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug || 'course';
}

// ---------- shared prompt sections ----------

const LEVEL_TEXT: Record<Level, string> = {
  beginner: 'a complete beginner',
  some: 'someone who knows the basics but has gaps',
  intermediate: 'an intermediate learner who wants to get solid',
  advanced: 'an advanced learner who wants depth and edge cases'
};

const PURPOSE_TEXT: Record<Purpose, string> = {
  exam: 'pass an upcoming exam',
  understand: 'really understand the topic, not just memorise it',
  skill: 'be able to use this as a practical skill',
  interest: 'learn it out of interest'
};

const DIFFICULTY_TEXT: Record<Difficulty, string> = {
  gentle: 'gentle: mostly recall and understanding, small steps, lots of encouragement',
  moderate: 'moderate: a balanced mix of recall, understanding and application',
  challenging: 'challenging: mostly application and analysis, multi-step problems',
  mixed: 'mixed: an even spread from easy to hard inside every quiz',
  exam: 'exam level: like the real exam, with the same task types and difficulty, getting harder towards the end of each unit'
};

const DEPTH_TEXT: Record<Depth, string> = {
  short: 'short: about 150-250 words of explanation per lesson',
  standard: 'standard: about 300-500 words of explanation per lesson',
  thorough: 'thorough: about 600-900 words of explanation per lesson, with edge cases'
};

const STYLE_TEXT: Record<ExplainStyle, string> = {
  steps: 'Explain step by step: the idea in one plain sentence, then how it works, one step at a time.',
  examples: 'Examples first: open each idea with a concrete case the learner can picture, work through it, and only then state the general rule in one clear sentence.',
  visual: 'Drawing first: wherever the idea has a shape (parts, a process, a cycle, a comparison), start from a "diagram" block and explain it part by part, naming the labels the learner can see. Keep the text beside it short.',
  questions: 'Question-led: move through the idea with questions the learner thinks about before reading on ("What would happen if ...?", "Why can\'t ...?"), each answered in the next sentence or two. Never leave a question unanswered.'
};

const KIND_TEXT: Record<QuestionKind, string> = {
  'multiple-choice': 'multiple-choice (4 options, exactly one correct)',
  'true-false': 'true-false (a claim that is clearly right or clearly wrong)',
  'short-answer': 'short-answer (a term or very short phrase)',
  'fill-blank': 'fill-blank (one key word missing from a sentence)',
  numeric: 'numeric (a calculated number, with "tolerance" when rounding is fair)',
  'multi-select': 'multi-select (several correct options)',
  matching: 'matching (2-6 pairs, e.g. term to meaning)',
  ordering: 'ordering (2-6 steps in the correct order)',
  chess: 'chess (a puzzle on a board: a legal FEN with the learner to move and the solution line in SAN, 1-3 learner moves)',
  written: 'written (an exam-style task answered in 2-5 sentences, with a model answer and 2-6 key points; use it for "explain", "describe" and "compare" tasks, at most one per lesson quiz)',
  hotspot: 'hotspot (the learner taps the right part of a simple SVG diagram you draw: a circuit, a table, a network or a labelled sketch)',
  code: 'code (a small programming task: the learner writes code in the app and it is checked by tests you write; see the CODE part of the schema)',
  shell: 'shell (a command-line task in a small practice terminal with its own file tree; see the SHELL part of the schema)',
  trace: 'trace (the learner fills in some cells of a trace table that follows a short program line by line; see the TRACE part of the schema)',
  comma: 'comma (the learner sets the missing commas in a sentence by tapping words; for language courses; see the COMMA part of the schema)',
  sql: 'sql (the learner writes a SELECT query against a small practice database and its result table is compared with yours; see the SQL part of the schema)'
};

/** Chess courses get the chess part of the schema too; every other course keeps it short. */
const CHESS_SCHEMA = [
  'CHESS (chess courses only)',
  'Worked example: { "id": "m1-l1-b2", "type": "chess", "mode": "show", "title": "...", "fen": "<legal FEN>", "caption": "what to look at first", "steps": [ { "move": "Nc7+", "note": "one sentence", "arrows": ["c7e8", "c7a8"], "highlights": ["c7"] } ] }',
  'Play it out: { "id": "m1-l1-b3", "type": "chess", "mode": "play", "title": "...", "fen": "<legal FEN>", "goal": "mate" | "promote" | "hold" | "free", "prompt": "what to do", "level": 1-5, "maxMoves": 20 }',
  'Puzzle question: { "id": "q-m1-l1-1", "kind": "chess", "prompt": "**White to move.** Win material with a fork.", "fen": "<legal FEN, the learner is the side to move>", "solution": ["Nc7+", "Kd7", "Nxa8"], "explanation": "...", "hint": "a nudge" }',
  '  "solution" alternates a move by the learner and the reply, and ENDS with a move by the learner (odd length). Use SAN. Any checkmating move is always accepted. Optional "alternatives": [[...other full lines...]] and "lastMove": "e7e5" (the move by the opponent that led to the position, UCI).',
  '  Only positions that can happen in a real game: one king per side, the side NOT to move is not in check, no pawns on the first or last rank.'
].join('\n');

/** Programming courses get the code part of the schema: runnable examples and checked exercises. */
const CODE_SCHEMA = [
  'CODE (programming courses only; "language" is "python" or "javascript")',
  'Runnable example block: { "id": "m1-l1-b3", "type": "code", "language": "python", "title": "...", "code": "name = \\"Ada\\"\\nprint(\\"Hello\\", name)", "caption": "what to notice" }',
  'Code question: { "id": "q-m1-l1-1", "kind": "code", "language": "python", "prompt": "Write a function `add(a, b)` that returns the sum.", "starter": "def add(a, b):\\n    pass\\n", "answer": "def add(a, b):\\n    return a + b\\n", "tests": [ { "call": "add(2, 3)", "expect": 5 }, { "call": "add(-1, 1)", "expect": 0 } ], "hints": ["...", "..."], "explanation": "..." }',
  '  A test either calls a function and compares the result as JSON ("call" + "expect"), or runs the whole program and compares what it prints ("output", with optional "stdin": input lines separated by \\n). Write 2-5 tests including an edge case. Make sure your "answer" passes every test.',
  '  No imports beyond the standard library, no files, no network. Keep tasks small: 3-15 lines of code.'
].join('\n');

/** Trace tables: a short program and the values after each line, some cells left for the learner. */
const TRACE_SCHEMA = [
  'TRACE (trace table questions)',
  'Trace question: { "id": "q-m1-l1-2", "kind": "trace", "prompt": "Fill in the trace table. The program:\\n\\n```\\na = 3\\nb = a + 2\\na = a * b\\n```\\n\\nThe table shows the values **after** each line.", "columns": ["Line", "a", "b"], "rows": [["1", "3", "-"], ["2", "3", "5"], ["3", "15", "5"]], "blanks": [[1, 2], [2, 1], [2, 2]], "explanation": "...", "hint": "..." }',
  '  "rows" is the COMPLETE correct table, every cell as text, one list per row with as many cells as "columns". "-" means not set yet. "blanks" lists the [row, column] cells (counted from 0) the learner fills in; leave the first column (the line) and some easy cells filled. 3-8 rows, 2-6 blanks. Work through the program yourself line by line before you write the rows.'
].join('\n');

/** SQL tasks run in the app on a small SQLite database the question builds itself. */
const SQL_SCHEMA = [
  'SQL (query questions, SQLite)',
  'SQL question: { "id": "q-m1-l1-3", "kind": "sql", "prompt": "Show the name and city of every customer from Berlin.", "setup": "CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);\\nINSERT INTO customers VALUES (1,\'Ana\',\'Berlin\'),(2,\'Ben\',\'Hamburg\'),(3,\'Cem\',\'Berlin\');", "answer": "SELECT name, city FROM customers WHERE city = \'Berlin\';", "starter": "SELECT ", "ordered": false, "explanation": "...", "hint": "..." }',
  '  "setup" builds the practice database (CREATE TABLE and INSERT, SQLite syntax, 3-10 rows per table) and runs fresh for every attempt. "answer" is your model SELECT: the learner\'s result table must match its result, columns and rows. Set "ordered": true only when the task asks for a sort order (ORDER BY). Use the same "setup" for the questions of one lesson, so the learner gets to know the tables. Run your answer against your setup in your head and check the result is not empty.'
].join('\n');

/** Shell tasks run in the app's practice terminal, which knows only the commands listed. */
const SHELL_SCHEMA = [
  'SHELL (practice terminal questions)',
  'Shell question: { "id": "q-m1-l1-4", "kind": "shell", "prompt": "Make a folder `backup` in your home folder.", "fs": { "home": { "anna": { "notes.txt": "milk\\nbread\\n", "Documents": { "report.txt": "Q1\\n" } } }, "tmp": {} }, "cwd": "/home/anna", "goal": { "exists": "/home/anna/backup" }, "answer": "mkdir backup", "explanation": "...", "hint": "..." }',
  '  "fs" is the starting file tree: a folder is an object, a file is its text. "cwd" is the folder the learner starts in. "goal" is ONE of: { "cmd": "<regular expression the typed command must match in full>" } for commands that only show something, { "exists": "/path" }, { "missing": "/path" }, { "cwd": "/path" } for cd, or { "file": "/path", "equals": "exact text" } / { "file": "/path", "contains": "text" }.',
  '  The terminal knows only these commands: pwd, echo, whoami, clear, cd, ls (-l, -a), cat, head (-n), wc (-l), grep (-i), mkdir (-p), touch, rm (-r), cp (-r), mv, and > or >> to write output into a file. No pipes, no other commands, no sudo. "answer" is a command that reaches the goal.'
].join('\n');

/** Comma questions: the app takes the commas out of the sentence itself. */
const COMMA_SCHEMA = [
  'COMMA (punctuation questions)',
  'Comma question: { "id": "q-m1-l1-5", "kind": "comma", "prompt": "Set the missing commas.", "answer": "The film, which we saw yesterday, was boring.", "explanation": "name the rule for every comma" }',
  '  "answer" is the COMPLETE correct sentence with its commas. The app removes them and the learner taps the words they belong after, so never repeat the sentence in "prompt". When a comma is optional, give a list with every correct version of the same sentence. 5-20 words. Now and then use a sentence that needs no comma.'
].join('\n');

/** Courses with practice get the drill and graph blocks: the drills the app can generate, and graphs. */
const PRACTICE_SCHEMA = [
  'PRACTICE BLOCKS (the app generates the problems itself, with worked solutions)',
  'Drill block: { "id": "m1-l1-b5", "type": "drill", "drill": "<one id below>", "level": 1 | 2 | 3, "count": 5 }',
  `  Drill ids: ${DRILLS.map((d) => d.id).join(', ')}.`,
  '  bin-dec, dec-bin, hex-dec, dec-hex, bin-hex: number systems. units: KB/KiB/MB/Mbit conversions. transfer: download times. cidr: prefix and subnet mask. subnet-hosts, subnet-network, subnet-broadcast: subnetting. kmh, motion, acceleration, free-fall, force, lever, work-power, mech-energy, density, pressure, heat: physics. linear: linear equations. percent: percentages. fractions: fraction arithmetic. scientific: powers of ten. ohm: Ohm\'s law. prefixes: unit prefixes (mA, kΩ). series, parallel: resistors. power: P = U·I and its forms. energy-cost: kWh and price. efficiency. wire: wire resistance. voltage-drop: in cables. load-current: current and breaker, one and three phases. sine: period, peak and effective value. purchase: trade discount, early payment discount, delivery. vat. selling-price: overheads, profit, customer discount. break-even. interest: by years, by days, supplier credit. depreciation: straight-line. quadratic: quadratic equations (p-q formula). line: slope and y-intercept.',
  'Graph block: { "id": "m1-l1-b6", "type": "graph", "title": "...", "functions": [ { "expr": "a*x^2 + b", "label": "f" } ], "params": [ { "name": "a", "min": -3, "max": 3, "step": 0.5, "value": 1, "label": "a" } ], "x": [-6, 6], "y": [-4, 8], "points": [[0, 0]], "caption": "what to try with the sliders" }',
  '  "expr" uses x, the parameter letters, + - * / ^, brackets and sin cos tan sqrt abs ln log exp, pi, e. 1-4 functions, at most 4 sliders (one letter each, not x).'
].join('\n');

function schemaFor(s: PromptSettings, schema: string): string {
  let out = schema.trim();
  if (s.extras.chess) out += `\n\n${CHESS_SCHEMA}`;
  if (s.extras.code || s.kinds.includes('code')) out += `\n\n${CODE_SCHEMA}`;
  if (s.kinds.includes('trace')) out += `\n\n${TRACE_SCHEMA}`;
  if (s.kinds.includes('sql')) out += `\n\n${SQL_SCHEMA}`;
  if (s.kinds.includes('shell')) out += `\n\n${SHELL_SCHEMA}`;
  if (s.kinds.includes('comma')) out += `\n\n${COMMA_SCHEMA}`;
  if (s.extras.practice) out += `\n\n${PRACTICE_SCHEMA}`;
  return out;
}

function list(lines: string[]): string {
  return lines.filter((line) => line.trim() !== '').map((line) => `- ${line}`).join('\n');
}

function section(title: string, body: string): string {
  return body.trim() === '' ? '' : `## ${title}\n\n${body.trim()}\n`;
}

/** Paragraphs and sections, separated by one blank line; empty parts are dropped. */
function join(parts: string[]): string {
  return parts
    .map((p) => p.trim())
    .filter((p) => p !== '')
    .join('\n\n');
}

function topicOf(s: PromptSettings): string {
  return s.topic.trim() || '(not given: choose the topic from my material)';
}

function role(s: PromptSettings): string {
  const subject = s.subject.trim() ? ` for ${s.subject.trim()}` : '';
  const exam = s.purpose === 'exam' ? ' and an experienced exam writer' : '';
  return `You are an expert teacher, instructional designer${exam}${subject}. You write courses that make people actually learn: clear explanations, worked examples, and lots of well-designed practice questions. You are precise and never invent facts.`;
}

function learner(s: PromptSettings): string {
  const lines = [
    `Topic: ${topicOf(s)}`,
    s.subject.trim() ? `Subject: ${s.subject.trim()}` : '',
    `Learner: ${LEVEL_TEXT[s.level]}.`,
    s.priorKnowledge.trim() ? `What they already know: ${s.priorKnowledge.trim()}` : '',
    `Goal: ${PURPOSE_TEXT[s.purpose]}.`,
    s.context.trim() ? `Context: ${s.context.trim()}` : '',
    s.purpose === 'exam' && s.examDetails.trim() ? `The exam: ${s.examDetails.trim()}` : '',
    s.tone.trim() ? `Tone: ${s.tone.trim()}` : 'Tone: clear, direct and friendly. No filler, no hype.'
  ];
  return section('Who this is for', list(lines));
}

function material(s: PromptSettings, step: 'outline' | 'later'): string {
  if (s.sourceMode === 'none') {
    return section(
      'Sources',
      list([
        'Use well-established knowledge only. If you are not sure something is correct, leave it out.',
        'Prefer the standard terms and definitions used in textbooks and exams for this topic.'
      ])
    );
  }
  const strict =
    s.strictness === 'only'
      ? 'Use ONLY my material. Do not add facts that are not in it. If something important is missing, mention it in the unit summary instead of inventing it.'
      : 'My material comes first: cover everything in it, use its terms, definitions and notation exactly. You may add well-established background knowledge to fill gaps; mark every addition with "(extra)" at the end of the sentence.';
  const where =
    s.sourceMode === 'attached'
      ? step === 'outline'
        ? 'My class material is attached to this message (files or images). Read all of it before you plan.'
        : 'Use the class material I attached earlier in this chat. If you cannot see it any more, tell me and stop.'
      : step === 'outline' || s.material.trim().length < 6000
        ? `My class material is between the <material> tags.\n\n<material>\n${s.material.trim() || '(I will paste it in my next message.)'}\n</material>`
        : 'Use the class material I pasted earlier in this chat.';
  const lines = [
    strict,
    'Never contradict my material. If it disagrees with what you know, follow my material and add a short note.',
    s.citeSources
      ? 'Every question\'s "explanation" ends with where it comes from in my material, e.g. "(Source: handout 2, page 3)" or "(Source: notes, section Subnetting)".'
      : '',
    'Before you write a question, find the sentence in my material that supports its correct answer. Drop questions you cannot support.'
  ];
  return section('My material', `${where}\n\n${list(lines)}`);
}

function languageRules(s: PromptSettings): string {
  if (s.languageMode === 'single') {
    const lang = languageName(s.primaryLanguage);
    const terms =
      s.termsLanguage === 'english' && s.primaryLanguage !== 'en'
        ? 'Keep established English technical terms in English, explained in the text.'
        : s.termsLanguage === 'both' && s.primaryLanguage !== 'en'
          ? 'When you introduce a technical term, give the English term in brackets the first time.'
          : '';
    return section(
      'Language',
      list([
        `Write everything in ${lang} ("${s.primaryLanguage}"). Set "language": "${s.primaryLanguage}" and "languages": ["${s.primaryLanguage}"].`,
        'Use the plain top-level fields (prompt, options, markdown, levels, ...). Do not add "i18n" objects.',
        terms
      ])
    );
  }
  const a = s.primaryLanguage;
  const b = s.secondLanguage;
  const terms =
    s.termsLanguage === 'primary'
      ? `In the ${languageName(b)} version, keep the ${languageName(a)} technical terms in brackets so the learner recognises them in the exam.`
      : s.termsLanguage === 'both'
        ? 'In both versions, give the technical term in the other language in brackets the first time it appears.'
        : 'Keep established English technical terms in English in both versions.';
  return section(
    'Languages (important)',
    list([
      `Write every piece of content in BOTH ${languageName(a)} ("${a}") and ${languageName(b)} ("${b}"). The learner switches between them with a button inside each lesson.`,
      `Set "language": "${a}" and "languages": ["${a}", "${b}"].`,
      `Every human-readable text goes into "i18n": { "${a}": { ... }, "${b}": { ... } } with the same meaning in both. The top-level fields (prompt, options, markdown, levels, explanation, hint, ...) hold a copy of the ${languageName(a)} text as the fallback.`,
      'Answers stay identical across languages where possible (indexes, numbers, true/false). For short-answer and fill-blank, put the accepted answers of each language in that language\'s "i18n" entry as "answer".',
      terms,
      'Both versions are complete and natural - not word-for-word machine translation.'
    ])
  );
}

function lessonRecipe(s: PromptSettings): string {
  const e = s.extras;
  const levels = s.threeLevels
    ? 'one "text" block with the explanation in three depths: "normal" (the standard explanation), "simple" (for someone who is lost: everyday words and a comparison) and "detailed" (precise terms, edge cases, why it works)'
    : 'one "text" block with the explanation ("normal" only)';
  const steps = [
    e.warmup
      ? 'Begin with a "quiz" block with "pretest": true holding 2 quick questions about what the lesson is going to teach. The learner guesses BEFORE reading (guessing first, even wrongly, makes the lesson stick better); these do not count for mastery. Ask about the core idea, make them answerable by a smart guess, and give each a short explanation.'
      : '',
    `${e.warmup ? 'Then' : 'Start with'} ${levels}. Length: ${DEPTH_TEXT[s.depth]}. Open with a concrete problem, puzzle or everyday question that this lesson lets the learner answer (one or two sentences, no "In this lesson we will"), then say in one sentence why it matters. Use small tables or numbered lists where they make things clearer.`,
    STYLE_TEXT[s.style],
    e.analogies ? 'Use a concrete everyday comparison or example for every abstract idea.' : '',
    e.chess
      ? 'This is a chess course: teach on the board. For every idea add a "chess" block with "mode": "show" (a worked example you step through: "fen" plus "steps", each with a "move" in SAN, a one-sentence "note", and optional "arrows" such as "e2e4" and "highlights" such as "f7"). In endgame lessons add a "chess" block with "mode": "play" so the learner plays the position out against the computer. Most quiz questions are "chess" puzzles (see the CHESS part of the schema). Use small, clear positions with few pieces, and check every position and every move yourself: an illegal FEN or move is rejected by the app.'
      : '',
    e.code
      ? 'This course teaches programming. Show examples as runnable "code" blocks (see the CODE part of the schema) so the learner can run and change them in the app; use fenced Markdown code blocks (```sql, ```bash, ...) only for languages the app cannot run. Keep examples short and commented. Most quiz questions of a lesson are "code" tasks checked by tests, plus a few questions about reading code (what does it print? where is the bug?).'
      : '',
    e.practice
      ? 'Where a lesson teaches a skill one of the app\'s drills covers (number systems, units, subnetting, equations, percent, fractions, Ohm\'s law, ...), add a "drill" block right after the worked example (see PRACTICE BLOCKS): "level" 1 in the first lesson on it, 2-3 later, "count" 4-6. Where a function or a relationship between two quantities is taught, add a "graph" block with sliders for its parameters and a caption that says what to try ("make a negative and watch ..."). Use them where they fit, not in every lesson.'
      : '',
    e.examples
      ? 'Add one "example" block: a fully worked example with numbered steps and the reasoning for each step, not just the result. At the step where beginners usually go wrong, stop with a line starting "**Your turn to explain:**" that asks why this step is done this way, and give the reason in the next line, so the learner explains it to themselves before reading on. Then hand the work over step by step: the first quiz questions of the lesson give a similar problem with the first steps already done, so the learner only finishes it, and later questions ask for the whole solution.'
      : '',
    'Write every formula in LaTeX between dollar signs ($R = \\frac{U}{I}$ inline; in the JSON every backslash is written twice, $$...$$ for a display formula on its own line); the app draws them.',
    e.diagrams || s.style === 'visual'
      ? 'Where a picture carries structure the words cannot (the parts of a thing, a process or cycle, a comparison, a graph, a layout), add a "diagram" block you draw yourself as SVG (see the schema): labels inside the drawing next to what they name, the palette words for colours, "accent" only for the one part the text is about, and an "alt" that says what the drawing shows. Place it right next to the text that explains it. At most 2 per lesson, and none where it would only decorate. For flowcharts, data models and message sequences, a ```mermaid code block inside the text (flowchart, erDiagram, sequenceDiagram or timeline) is fine too. Never use ASCII art.'
      : 'Where a diagram makes an idea clearer (a process, a data model, a sequence of messages), draw it as a ```mermaid code block inside the text (flowchart, erDiagram, sequenceDiagram or timeline) instead of describing it in words or ASCII art.',
    '"callout" block with style "keypoint": the 2-4 things to remember from this lesson, each as its own "- " bullet in one short sentence. The app turns these bullets into the checklist for the learner\'s brain dump, so each bullet must be a complete, checkable idea.',
    e.checkins
      ? 'In lessons longer than a few paragraphs, split the explanation into two "text" blocks and put a "quiz" block with ONE quick check-in question between them, so the learner recalls the first half before reading on.'
      : '',
    e.mistakes ? '"callout" block with style "warning": the most common mistake or misconception, why people make it, and how to avoid it.' : '',
    e.examTips ? '"callout" block with style "tip": how this shows up in exams and what examiners look for.' : '',
    e.images
      ? '"image" block only where seeing the real thing helps (a photo of an organism, a device, a place, a historic document, a microscope view), not for ideas a drawing explains better: "url": null, a precise "searchTerm" in English that would find it on Wikimedia Commons, and an "alt" that says what the learner should notice. Never invent an image URL. At most one per lesson.'
      : '',
    e.videos
      ? '"video" block where a short video genuinely helps (at most one per lesson, not in every lesson): a precise "searchTerm" for YouTube and a "title" saying what to look for, e.g. "An animation of the light reactions". The app opens a YouTube search, so never write a "url" unless you are completely certain the video exists.'
      : 'No "video" blocks.',
    e.flashcards ? '"flashcards" block with 3-6 cards for the key terms and facts (not copies of quiz questions).' : '',
    e.summaries ? '"callout" block with style "note": a 2-4 line summary of the lesson.' : '',
    e.reading
      ? '"callout" block with style "note" whose markdown starts with "**Read more**": 1-2 real references for this lesson (a textbook chapter, official documentation or a Wikipedia article) so the learner can double-check. Only list sources you are certain exist; give the exact title and, for websites, the full link.'
      : '',
    `Finish with one "quiz" block of ${s.questionsPerLesson} questions.`,
    s.questionsPerLesson >= 3
      ? 'From the second lesson on, one question of every lesson quiz looks back: it asks again about an earlier lesson (of this unit or an earlier one) in a new way, and has "skillId" set to that earlier lesson\'s id. Pick what is most likely to be forgotten or mixed up with today\'s idea. Spaced questions like this are what make knowledge last.'
      : ''
  ];
  return section('Every lesson, in this order', list(steps));
}

function questionRules(s: PromptSettings): string {
  const chosen = s.kinds.length > 0 ? s.kinds : ALL_KINDS;
  // Chess puzzles are offered only to chess courses, never by default.
  const kinds: QuestionKind[] = s.extras.chess ? ['chess', ...chosen.filter((k) => k !== 'chess')] : chosen;
  const lines = [
    `Allowed question kinds: ${kinds.map((k) => KIND_TEXT[k]).join('; ')}. Pick the kind that fits the content, vary them, and use each allowed kind at least once per unit.`,
    `Difficulty: ${DIFFICULTY_TEXT[s.difficulty]}.`,
    'Every lesson quiz mixes levels: about 40% recall and understanding, 40% applying it to a new case, 20% analysing or comparing. Every question checks the lesson goal, not trivia.',
    'Write each question in this order in your head: first solve it yourself and write the correct answer, then list 2-3 mistakes a real learner would make on it, then turn exactly those mistakes into the wrong options. Wrong options are believable: build them from real misconceptions and typical calculation slips. Keep options similar in length and style. Exactly one correct option (multiple-choice). Put the correct option in a different position each time.',
    'Do not only ask for facts. In every unit also use: "find the mistake" (show a short worked solution with one wrong step and ask which step is wrong), "why" questions (which reason explains this?), putting solution steps in order (ordering), and real-life scenarios where the learner applies the idea.',
    'Never use "all of the above", "none of the above", trick wording or double negatives. Ask positively.',
    'Every question has an "explanation" that teaches (why the answer is right, and why the tempting wrong answer is wrong) and a "hint" that nudges without giving the answer away.',
    s.progressiveHints
      ? 'Also give "hints": 2-3 hints that get more specific step by step (the last one almost solves it, but still is not the answer).'
      : '',
    'Option-based kinds (multiple-choice, multi-select) ALWAYS have "rationales": one short line for EVERY option saying why it is right or wrong. The app shows the rationale of the option the learner picked, so it must explain that specific mistake.',
    'GRADING: short-answer and fill-blank answers are checked by exact match after lowercasing, trimming and removing final punctuation. So ask for ONE word, number or very short term, and list every accepted spelling, synonym, abbreviation and plural in "answer" (e.g. ["DNS", "Domain Name System"]). Never expect a full sentence.',
    'numeric: the unit goes in the prompt ("in bits"), the "answer" is just the number. Add "tolerance" when rounding is fair.',
    s.variants
      ? 'For every core idea of a lesson, write 2-3 variants of the same question (same idea, different numbers, wording or question kind) and give them the same "variantGroup" (e.g. "m1-l2-subnet-mask"). The app asks a different variant when it brings a question back for review, so the learner remembers the idea and not the wording.'
      : '',
    s.examOperators && s.purpose === 'exam'
      ? 'Use the task verbs of German exams ("Operatoren") in the question wording where they fit: nennen, beschreiben, erklären, erläutern, berechnen, vergleichen, beurteilen. Spread the three requirement levels (Anforderungsbereiche I reproduce, II apply, III evaluate) across every unit.'
      : '',
    s.purpose === 'exam'
      ? 'Where the real exam gives documents to work from (a customer letter, a data sheet, a price list, a table of measurements), add them to the quiz, module-test or final-exam block as "attachments": [ { "title": "Customer letter", "body": "<markdown; tables welcome>" } ]. The questions then refer to them ("See attachment 1"). Write your own documents in that style; never copy real exam papers.'
      : ''
  ];
  return section('Questions', list(lines));
}

function idRules(courseId: string): string {
  return section(
    'Ids',
    list([
      `The course id is "${courseId}" - use exactly this.`,
      'Units are "m1", "m2", ...; lessons "m1-l1", "m1-l2", ...; blocks "m1-l1-b1", ...; questions "q-m1-l1-1", ...; unit tests "m1-test" with questions "q-m1-t-1", ...; the final exam "final-exam" with questions "q-final-1", ...',
      'Every id is unique across the whole course. Ids only use letters, digits, "-", "_" and ".".'
    ])
  );
}

function outputRules(wrapper: string): string {
  return section(
    'Output',
    list([
      'Reply with ONE ```json code block and nothing else: no introduction, no comments inside the JSON, no text after it.',
      'The JSON must be valid: double quotes, no trailing commas, no comments, no "..." placeholders. Escape quotes and backslashes inside strings; write line breaks in Markdown text as \\n.',
      `Shape: ${wrapper}`
    ])
  );
}

/** Checks every prompt that writes lessons shares. */
function lessonChecks(s: PromptSettings): string[] {
  return [
    s.questionsPerLesson >= 3 ? 'From the second lesson on, every lesson quiz has one look-back question whose "skillId" names an earlier lesson.' : '',
    'Every "diagram" and "image" has an "alt", and every label in a diagram is correct and matches the text.',
    'No "video" block has a "url" you are not certain of.'
  ].filter((line) => line !== '');
}

function selfCheck(extra: string[] = []): string {
  return section(
    'Before you answer, check silently',
    list([
      'Every lesson follows the order above and nothing is left empty or marked TODO.',
      'Every correct answer is actually correct, and every question can be answered from what the lessons teach.',
      'short-answer / fill-blank answers are short and list all accepted variants.',
      'No id is used twice.',
      ...extra,
      'The JSON parses.'
    ])
  );
}

function extraInstructions(s: PromptSettings): string {
  return s.extraInstructions.trim() ? section('My extra instructions (follow them)', s.extraInstructions.trim()) : '';
}

// ---------- the prompts ----------

function sizeText(s: PromptSettings): string {
  return s.autoSize
    ? 'Choose the number of units yourself (usually 3-8) so the course covers the topic well; 3-5 lessons per unit. Each lesson teaches ONE idea.'
    : `Exactly ${s.modules} units with about ${s.lessonsPerModule} lessons each. Each lesson teaches ONE idea.`;
}

/** Step 1 of the step-by-step flow: plan the course. No lesson content yet. */
export function outlinePrompt(s: PromptSettings): string {
  const courseId = courseIdFor(s.topic);
  const languages = s.languageMode === 'bilingual' ? `["${s.primaryLanguage}", "${s.secondLanguage}"]` : `["${s.primaryLanguage}"]`;
  return join([
    role(s),
    '# Step 1: plan the course',
    'We will build a course together in several steps. In THIS step you only write the plan (the outline). I import it into my learning app, then ask you for each unit\'s full content in later messages. Do not write lesson content yet.',
    learner(s),
    material(s, 'outline'),
    section(
      'How to plan',
      list([
        sizeText(s),
        'Order everything so each lesson only needs earlier lessons. Start with the foundations.',
        'Each lesson "goal" is one sentence with an observable verb: what the learner can DO afterwards ("calculate the network address of a subnet", not "understand subnets").',
        'Each unit "summary" says in 1-2 sentences what the unit covers and why it matters.',
        s.sourceMode !== 'none' ? 'Every topic in my material appears in some lesson. Nothing important is skipped.' : '',
        'Titles are short and specific (2-6 words).'
      ])
    ),
    s.languageMode === 'bilingual'
      ? section('Languages', list([`Write titles, summaries and goals in ${languageName(s.primaryLanguage)}; the full content comes later in both languages.`]))
      : section('Language', list([`Write in ${languageName(s.primaryLanguage)}.`])),
    idRules(courseId),
    extraInstructions(s),
    outputRules(
      `{"schemaVersion": 2, "id": "${courseId}", "title": "...", "subject": "${s.subject.trim() || '...'}", "level": "...", "language": "${s.primaryLanguage}", "languages": ${languages}, "modules": [{"id": "m1", "title": "...", "summary": "...", "lessons": [{"id": "m1-l1", "title": "...", "goal": "...", "blocks": []}]}]}. Lessons have "blocks": [] for now. No tests and no final exam yet.`
    ),
    selfCheck(['The outline covers the whole topic in a sensible order.'])
  ]);
}

/** Step 2 (repeated): one unit's full content, for a course whose outline is already imported. */
export function unitPrompt(s: PromptSettings, course: Course, moduleId: string, schema: string): string {
  const index = course.modules.findIndex((m) => m.id === moduleId);
  const unit = course.modules[index];
  if (!unit) return '';
  const earlier = course.modules.slice(0, index).map((m) => `"${m.title}"`);
  const outline = JSON.stringify(
    {
      id: course.id,
      title: course.title,
      modules: course.modules.map((m) => ({ id: m.id, title: m.title, summary: m.summary, lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, goal: l.goal })) }))
    },
    null,
    2
  );
  return join([
    role(s),
    `# Step ${index + 2}: write unit ${index + 1} of ${course.modules.length} - "${unit.title}"`,
    `Write the FULL content of unit "${unit.id}" ("${unit.title}") of the course "${course.title}" (id "${course.id}"). Keep the unit id, lesson ids, titles and goals from the outline exactly. Write every lesson completely now.`,
    earlier.length > 0
      ? `Earlier units (${earlier.join(', ')}) are already written. Build on them, do not re-teach them, and in the unit test mix in 1-2 questions that connect this unit to earlier ones.`
      : 'This is the first unit: assume nothing beyond what the learner already knows.',
    section('The course outline', '```json\n' + outline + '\n```'),
    learner(s),
    material(s, 'later'),
    languageRules(s),
    lessonRecipe(s),
    questionRules(s),
    section(
      'Unit test',
      list([
        `End the unit with "test": {"id": "${unit.id}-test", "type": "module-test", "questions": [ ${s.testQuestions} questions ]}.`,
        'The test covers every lesson of the unit, mixes the question kinds, and is a little harder than the lesson quizzes. Give each test question a "skillId" with the lesson id it checks (e.g. "' + (unit.lessons[0]?.id ?? `${unit.id}-l1`) + '").'
      ])
    ),
    section(
      'Glossary',
      list([
        'Give the unit a "glossary" with its 4-10 key technical terms: each with "term", a one-sentence "definition" and, where people use them, "aliases" (abbreviations, plurals, other spellings).',
        s.languageMode === 'bilingual' ? `Add "i18n" with the term and definition in both languages ("${s.primaryLanguage}" and "${s.secondLanguage}").` : '',
        'Use the term exactly as it appears in the lesson text, so the app can find and underline it.'
      ])
    ),
    idRules(course.id),
    extraInstructions(s),
    section('Schema (follow exactly)', schemaFor(s, schema)),
    outputRules(
      `{"courseId": "${course.id}", "module": {"id": "${unit.id}", "title": "${unit.title}", "summary": "...", "lessons": [ ...every lesson with all its blocks... ], "test": { ... }}}`
    ),
    selfCheck([`All ${unit.lessons.length || 'planned'} lessons of this unit are complete, each ending with a quiz of ${s.questionsPerLesson} questions.`, 'The unit test exists and has the right number of questions.', ...lessonChecks(s)])
  ]);
}

/** Last step: a cumulative final exam for a course whose units are written. */
export function finalExamPrompt(s: PromptSettings, course: Course, schema: string): string {
  const units = course.modules.map((m, i) => `${i + 1}. ${m.title}: ${m.lessons.map((l) => l.title).join(', ')}`).join('\n');
  return join([
    role(s),
    `# Final step: the final exam for "${course.title}"`,
    `Write a cumulative final exam of ${s.finalExamQuestions} questions for the course "${course.title}" (id "${course.id}").`,
    section('What the course covers', units),
    learner(s),
    material(s, 'later'),
    languageRules(s),
    questionRules(s),
    section(
      'Exam design',
      list([
        'Cover every unit, weighted by how important it is. Mix units (interleave) instead of going unit by unit.',
        'Start with a few warm-up questions, then mostly application, and end with the hardest ones.',
        s.purpose === 'exam' && s.examDetails.trim() ? `Make it feel like the real exam: ${s.examDetails.trim()}` : '',
        'Give each question a "skillId" with the id of the lesson it checks.'
      ])
    ),
    idRules(course.id),
    extraInstructions(s),
    section('Schema (follow exactly)', schemaFor(s, schema)),
    outputRules(`{"courseId": "${course.id}", "finalExam": {"id": "final-exam", "type": "final-exam", "questions": [ ... ]}}`),
    selfCheck([`Exactly ${s.finalExamQuestions} questions, every unit represented.`])
  ]);
}

/** Everything in one reply: for small courses (a refresher) or tools with long replies. */
export function singlePrompt(s: PromptSettings, schema: string): string {
  const courseId = courseIdFor(s.topic);
  const languages = s.languageMode === 'bilingual' ? `["${s.primaryLanguage}", "${s.secondLanguage}"]` : `["${s.primaryLanguage}"]`;
  return join([
    role(s),
    '# Write the complete course in one reply',
    learner(s),
    material(s, 'outline'),
    section(
      'Plan',
      list([
        sizeText(s),
        'Order everything so each lesson only needs earlier lessons.',
        'Each lesson "goal" is one sentence with an observable verb: what the learner can DO afterwards.'
      ])
    ),
    languageRules(s),
    lessonRecipe(s),
    questionRules(s),
    section(
      'Tests',
      list([
        `Every unit ends with "test": {"id": "m1-test", "type": "module-test", "questions": [ ${s.testQuestions} questions ]} covering all its lessons; each question has a "skillId" with the lesson id it checks.`,
        s.finalExam
          ? `Add "finalExam": {"id": "final-exam", "type": "final-exam", "questions": [ ${s.finalExamQuestions} questions ]} covering the whole course, interleaving the units.`
          : 'No final exam.'
      ])
    ),
    idRules(courseId),
    extraInstructions(s),
    section('Schema (follow exactly)', schemaFor(s, schema)),
    outputRules(
      `{"schemaVersion": 2, "id": "${courseId}", "title": "...", "subject": "${s.subject.trim() || '...'}", "level": "...", "language": "${s.primaryLanguage}", "languages": ${languages}, "modules": [ ... ]${s.finalExam ? ', "finalExam": { ... }' : ''}}`
    ),
    selfCheck(['Every unit has its lessons and its test.', ...lessonChecks(s)])
  ]);
}

/** The repair prompt: fix only what the app's validator reported. */
export function fixPrompt(errors: string, brokenJson: string): string {
  return join([
    'My learning app could not import the JSON below. It reported these problems:',
    errors.trim(),
    'Fix ONLY these problems. Do not change, add or remove anything else. Reply with the complete corrected JSON in ONE ```json code block and nothing else.',
    brokenJson.trim()
  ]);
}

/**
 * A second, separate check of a written unit (or the final exam). Asking a fresh chat to review
 * the content catches far more wrong answers than the writer's own self-check. The reply is the
 * corrected unit in the same import shape, so the learner just imports it again.
 */
export function checkPrompt(course: Course, target: string): string {
  const isExam = target === 'final-exam';
  const unit = isExam ? undefined : course.modules.find((m) => m.id === target);
  if (!isExam && !unit) return '';
  if (isExam && !course.finalExam) return '';
  const payload = isExam ? { courseId: course.id, finalExam: course.finalExam } : { courseId: course.id, module: unit };
  const what = isExam ? `the final exam of the course "${course.title}"` : `unit "${unit?.title ?? target}" of the course "${course.title}"`;
  const languages = (course.languages && course.languages.length > 0 ? course.languages : [course.language ?? 'en']).map(languageName);
  return join([
    `You are a careful subject expert and exam reviewer. Check ${what} below before a student studies it. You did not write it, so do not trust it: check everything yourself.`,
    section(
      'Check every question',
      list([
        'Solve the question yourself first, then compare with the given "answer". Is the marked answer really correct? Is there exactly one correct option where there should be one?',
        'Could a careful student argue that another option is also correct? Then reword the question or the option.',
        'Do the "explanation", "hint", "hints" and "rationales" match the correct answer and teach something? Does every option of a multiple-choice or multi-select question have a rationale?',
        'short-answer / fill-blank: is the answer one short term, and are all reasonable spellings and synonyms listed?',
        'Can the question be answered from what the lessons teach?'
      ])
    ),
    section(
      'Check the lessons',
      list([
        'Is every fact, definition, formula and number correct? Fix anything that is wrong or misleading.',
        'Is any YouTube link or reference likely to be invented? Remove links and references you are not certain exist; a video block may keep its "searchTerm" instead of a "url".',
        'Does every "diagram" show what the text says, with correct labels in the right places? Fix wrong labels and arrows. Does every diagram and image have an "alt" that says what it shows? Add one where it is missing.'
      ])
    ),
    section(
      'Rules for your fixes',
      list([
        'Keep every id, the structure and everything that is already correct exactly as it is.',
        'Only change what is wrong. Do not shorten, rewrite or "improve" correct content.',
        `Keep the language of the content (${languages.join(' and ')}), including any "i18n" translations.`
      ])
    ),
    section(
      'Reply',
      list([
        'First a short list of what you changed and why (at most 10 lines). If nothing was wrong, say so.',
        'Then the complete corrected JSON in ONE ```json code block, in exactly the same shape as below, so it can be imported again.'
      ])
    ),
    '```json\n' + JSON.stringify(payload, null, 2) + '\n```'
  ]);
}

/**
 * Brings a unit written to an older prompt up to the current lesson standard. Progress, notes and
 * review history hang on the lesson, block and question ids, so the reply must keep every one of
 * them; new blocks and questions get new ids. The reply is the unit in its import shape.
 */
export function upgradePrompt(s: PromptSettings, course: Course, moduleId: string, schema: string): string {
  const index = course.modules.findIndex((m) => m.id === moduleId);
  const unit = course.modules[index];
  if (!unit || unit.lessons.every((l) => l.blocks.length === 0)) return '';
  const e = s.extras;
  const languages = (course.languages && course.languages.length > 0 ? course.languages : [course.language ?? 'en']).map(languageName);
  const earlier = course.modules.slice(0, index).flatMap((m) => m.lessons.map((l) => `${l.id} (${l.title})`));
  const firstLesson = unit.lessons[0]?.id ?? `${unit.id}-l1`;
  return join([
    `You are an experienced teacher and course designer. The unit below, "${unit.title}" of the course "${course.title}", was written some time ago. Bring it up to the standard described here so it teaches better. A student is already studying this course.`,
    section(
      'Keep (important)',
      list([
        'Keep EVERY existing id exactly as it is: the unit id, every lesson id, every block id and every question id. The student\'s progress, notes and review history are tied to them. Never reuse an old id for something new.',
        'Keep correct content. Improve it, add to it, fix what is wrong, but do not drop explanations, questions or examples that work.',
        `New blocks and questions get new ids in the same style that are not used anywhere in the unit (for example "${firstLesson}-diagram-1" or "${firstLesson}-q9").`,
        `Keep the language of the content (${languages.join(' and ')}). Where the unit has "i18n" translations, give everything you add the same translations.`
      ])
    ),
    section(
      'Bring every lesson up to this standard',
      list([
        'The explanation opens with a concrete problem, puzzle or everyday question that the lesson lets the learner answer, then says in one sentence why it matters. Rewrite an opening like "In this lesson we will ..." into that.',
        STYLE_TEXT[s.style],
        e.diagrams || s.style === 'visual'
          ? 'Where a picture carries structure the words cannot (the parts of a thing, a process or cycle, a comparison, a layout), add a "diagram" block you draw yourself as SVG (see the schema), right next to the text it explains: labels inside the drawing, the palette words for colours, "accent" only for the one part the text is about, and an "alt" that says what it shows. At most 2 per lesson, none just for decoration. Replace any ASCII art with a diagram or a ```mermaid block.'
          : 'Replace any ASCII art with a ```mermaid code block (flowchart, erDiagram, sequenceDiagram or timeline).',
        e.examples
          ? 'In each "example" block, at the step where beginners usually go wrong, add a line starting "**Your turn to explain:**" that asks why this step is done this way, with the reason in the next line. A lesson that teaches a method and has no worked example gets one.'
          : '',
        'The "keypoint" callout has 2-4 "- " bullets, each one complete, checkable idea in one short sentence. Add the callout where it is missing.',
        e.mistakes ? 'Each lesson has a "warning" callout with the most common mistake, why people make it and how to avoid it. Add it where it is missing.' : '',
        e.warmup
          ? 'A lesson without a warm-up gets a "quiz" block with "pretest": true at the very start: 2 quick questions about the core idea that a smart guess can answer, each with a short explanation.'
          : '',
        'Every "image" and "diagram" has an "alt" that says what the learner should notice. An "image" whose "url" you are not certain is real gets "url": null and a precise English "searchTerm" for Wikimedia Commons instead.',
        e.videos
          ? 'Every "video" block with a YouTube "url" you are not completely certain exists loses the "url" and gets a precise "searchTerm" and a "title" saying what to look for. The app opens a YouTube search for it.'
          : 'Remove "video" blocks whose "url" you are not completely certain exists.',
        s.questionsPerLesson >= 3
          ? `From the second lesson on, each lesson quiz gets one look-back question (a new question added to it) that asks again, in a new way, about an earlier lesson${earlier.length > 0 ? ' of this unit or an earlier unit' : ' of this unit'}, with "skillId" set to that lesson's id. Pick what is most likely forgotten or mixed up with today's idea.${earlier.length > 0 ? ` Earlier lessons: ${earlier.slice(-12).join(', ')}.` : ''}`
          : '',
        'Option-based questions (multiple-choice, multi-select) have "rationales": one short line for every option. Every question has an "explanation" that says why the answer is right and why the tempting wrong answer is wrong, and a "hint" that does not give it away.',
        'While you are at it, check every fact and every marked answer, and fix anything wrong.'
      ])
    ),
    unit.glossary && unit.glossary.length > 0
      ? ''
      : section('Glossary', list(['The unit has no "glossary" yet: add one with its 4-10 key terms, each with "term", a one-sentence "definition" and, where people use them, "aliases". Use each term exactly as it appears in the lesson text.'])),
    section(
      'Reply',
      list([
        'First a short list of what you changed (at most 10 lines).',
        'Then the complete improved unit as JSON in ONE ```json code block, in exactly the same shape as below ({"courseId": ..., "module": ...}), so it can be imported again.'
      ])
    ),
    section('Schema (follow exactly)', schemaFor(s, schema)),
    '```json\n' + JSON.stringify({ courseId: course.id, module: unit }, null, 2) + '\n```'
  ]);
}

/** Tips shown next to the prompt for the chosen chat tool. Keys into the i18n file. */
export function toolTipKeys(tool: ChatTool): string[] {
  const common = ['create.tip.newChat', 'create.tip.cutOff'];
  switch (tool) {
    case 'chatgpt':
      return ['create.tip.chatgpt', ...common];
    case 'claude':
      return ['create.tip.claude', ...common];
    case 'gemini':
      return ['create.tip.gemini', ...common];
    case 'deepseek':
      return ['create.tip.deepseek', ...common];
    default:
      return common;
  }
}

/** Which unit prompts are still needed: units whose lessons have no content yet. */
export function unitStatus(course: Course): { moduleId: string; title: string; written: boolean }[] {
  return course.modules.map((m) => ({
    moduleId: m.id,
    title: m.title,
    written: m.lessons.length > 0 && m.lessons.every((l) => l.blocks.length > 0)
  }));
}
