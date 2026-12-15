// Fixing a question by hand: the prompt, the options, which answer is right, and the explanation.
// The change is written in the language the learner is reading: when the question has its own text
// for that language, that text changes; otherwise the main text does. Kinds with more structure
// (code, matching, chess ...) keep going through the fix prompt.

import { validateCourse } from './validate.ts';
import type { Block, Course, Question, QuestionAnswer, QuestionKind } from './types.ts';

export const EDITABLE_KINDS: QuestionKind[] = ['multiple-choice', 'true-false', 'short-answer', 'fill-blank', 'numeric', 'multi-select'];

export const isEditable = (q: Question): boolean => EDITABLE_KINDS.includes(q.kind);

export interface QuestionEdit {
  prompt: string;
  options?: string[];
  answer: QuestionAnswer;
  explanation: string;
}

type Field = 'prompt' | 'options' | 'answer' | 'explanation';

/** Where a field is read from for a language: its i18n entry when it has one, else the main field. */
function holder(q: Question, lang: string, field: Field): Record<string, unknown> {
  const local = q.i18n?.[lang] as Record<string, unknown> | undefined;
  return local && local[field] !== undefined ? local : (q as unknown as Record<string, unknown>);
}

/** The question as the learner sees it in this language, ready to fill the edit form. */
export function editValues(q: Question, lang: string): QuestionEdit {
  const get = (f: Field) => holder(q, lang, f)[f];
  const options = get('options');
  return {
    prompt: String(get('prompt') ?? ''),
    ...(Array.isArray(options) ? { options: [...(options as string[])] } : {}),
    // A JSON copy, not structuredClone: in the app the question is a reactive proxy, which cannot be cloned.
    answer: (get('answer') === undefined ? undefined : JSON.parse(JSON.stringify(get('answer')))) as QuestionAnswer,
    explanation: String(get('explanation') ?? '')
  };
}

function blocksOf(course: Course): Block[] {
  const out: Block[] = [];
  for (const m of course.modules) {
    for (const l of m.lessons) out.push(...l.blocks);
    if (m.test) out.push(m.test);
  }
  if (course.finalExam) out.push(course.finalExam);
  return out;
}

/** Finds a question anywhere in the course (lessons, unit tests, the final exam). */
export function findQuestion(course: Course, questionId: string): Question | undefined {
  for (const block of blocksOf(course)) {
    const found = (Array.isArray(block.questions) ? (block.questions as Question[]) : []).find((q) => q?.id === questionId);
    if (found) return found;
  }
  return undefined;
}

export type EditResult = { ok: true; course: Course } | { ok: false; error: string };

/** Returns a new course with the question changed, or the reason it cannot be saved. */
export function applyEdit(course: Course, questionId: string, lang: string, edit: QuestionEdit): EditResult {
  const next = structuredClone(course);
  const q = findQuestion(next, questionId);
  if (!q) return { ok: false, error: 'missing' };
  if (!isEditable(q)) return { ok: false, error: 'kind' };
  const prompt = edit.prompt.trim();
  if (!prompt) return { ok: false, error: 'prompt' };
  const options = edit.options?.map((o) => o.trim());
  if (options && (options.length < 2 || options.some((o) => o === ''))) return { ok: false, error: 'options' };

  holder(q, lang, 'prompt').prompt = prompt;
  if (options) holder(q, lang, 'options').options = options;
  holder(q, lang, 'answer').answer = edit.answer;
  const explanation = edit.explanation.trim();
  const where = holder(q, lang, 'explanation');
  if (explanation) where.explanation = explanation;
  else delete where.explanation;

  const check = validateCourse(next);
  if (!check.ok || !check.course) return { ok: false, error: check.errors[0] ?? 'invalid' };
  return { ok: true, course: check.course };
}
