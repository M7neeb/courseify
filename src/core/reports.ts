// Reported questions: a learner flags a question that looks wrong while studying; later one
// prompt asks a chat assistant to fix all of them, and the answer is imported back over the old ones.

import type { Block, Course, CourseMastery, Question, QuestionReport } from './types.ts';
import { languageName } from './promptBuilder.ts';

export const REPORT_REASONS: readonly QuestionReport['reason'][] = ['wrong', 'unclear', 'typo', 'other'];

/** Every question of a course with where it lives, in course order. */
export function allQuestions(course: Course): { question: Question; where: string }[] {
  const out: { question: Question; where: string }[] = [];
  const add = (block: Block | undefined, where: string) => {
    for (const q of (Array.isArray(block?.questions) ? (block?.questions as Question[]) : [])) out.push({ question: q, where });
  };
  for (const m of course.modules) {
    for (const l of m.lessons) for (const b of l.blocks) add(b, `${m.title} / ${l.title}`);
    add(m.test, `${m.title} / test`);
  }
  add(course.finalExam, 'final exam');
  return out;
}

/** The reported questions of a course that still exist, with their reports. */
export function reportedQuestions(course: Course, reports: Record<string, QuestionReport> | undefined): { question: Question; where: string; report: QuestionReport }[] {
  if (!reports) return [];
  return allQuestions(course)
    .filter(({ question }) => reports[question.id])
    .map((entry) => ({ ...entry, report: reports[entry.question.id] as QuestionReport }));
}

const REASON_TEXT: Record<QuestionReport['reason'], string> = {
  wrong: 'the marked answer seems wrong',
  unclear: 'the question is unclear or has more than one right answer',
  typo: 'there is a typo or a language mistake',
  other: 'something else is wrong'
};

/** The prompt that asks a chat assistant to fix the reported questions and send them back for import. */
export function fixQuestionsPrompt(course: Course, reported: ReturnType<typeof reportedQuestions>): string {
  const languages = (course.languages && course.languages.length > 0 ? course.languages : [course.language ?? 'en']).map(languageName).join(' and ');
  const items = reported
    .map(({ question, where, report }, i) => {
      const note = report.note?.trim() ? `\nMy note: ${report.note.trim()}` : '';
      return `### ${i + 1}. ${where}\nProblem: ${REASON_TEXT[report.reason]}.${note}\n\`\`\`json\n${JSON.stringify(question, null, 2)}\n\`\`\``;
    })
    .join('\n\n');
  return [
    `You are a careful subject expert. I study the course "${course.title}" and reported the questions below as faulty. Check each one yourself: solve it, compare with the marked answer, and read every text field.`,
    '## Rules',
    [
      '- Fix what is wrong. If a question is actually correct, keep it unchanged and say so.',
      '- Keep every "id", "kind" and "skillId" exactly as they are.',
      `- Keep the language of the content (${languages}), including every "i18n" translation; fix the same mistake in all languages.`,
      '- Keep the shape of each question: the same fields, valid for its kind.'
    ].join('\n'),
    '## The reported questions',
    items,
    '## Reply',
    `First one short line per question with what you changed. Then ONE \`\`\`json code block with exactly this shape and nothing else in it: {"courseId": "${course.id}", "questions": [ ...every corrected question, complete... ]}`
  ].join('\n\n');
}

/**
 * Puts corrected questions into a course, replacing the questions with the same id wherever they
 * are. Returns the new course, or the ids that were not found.
 */
export function replaceQuestions(course: Course, questions: readonly Question[]): { course: Course; missing: string[] } {
  const next = structuredClone(course);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const found = new Set<string>();
  const patch = (block: Block | undefined) => {
    if (!block || !Array.isArray(block.questions)) return;
    block.questions = (block.questions as Question[]).map((q) => {
      const fixed = byId.get(q.id);
      if (!fixed) return q;
      found.add(q.id);
      return structuredClone(fixed);
    });
  };
  for (const m of next.modules) {
    for (const l of m.lessons) for (const b of l.blocks) patch(b);
    patch(m.test);
  }
  patch(next.finalExam);
  return { course: next, missing: questions.map((q) => q.id).filter((id) => !found.has(id)) };
}

/** A question the learner keeps forgetting, with where it is, how often it slipped and what they answered instead. */
export interface SlippingQuestion {
  question: Question;
  where: string;
  lapses: number;
  wrongAnswers: string[];
}

/** Puts a stored answer into words: option answers are shown by their text, not their number. */
function describeGiven(question: Question, given: unknown): string {
  const option = (i: unknown) => (typeof i === 'number' && question.options?.[i] !== undefined ? `"${question.options[i]}"` : JSON.stringify(i));
  if (typeof given === 'number' && question.options) return option(given);
  if (Array.isArray(given) && question.options && given.every((g) => typeof g === 'number')) return given.map(option).join(', ');
  if (typeof given === 'string') return `"${given}"`;
  return JSON.stringify(given) ?? 'no answer';
}

/** The slipping questions of a course that still exist, each with its last few distinct wrong answers. */
export function slippingQuestions(course: Course, mastery: CourseMastery | undefined, questionIds: readonly string[]): SlippingQuestion[] {
  const wanted = new Set(questionIds);
  return allQuestions(course)
    .filter(({ question }) => wanted.has(question.id))
    .map(({ question, where }) => {
      const wrong: string[] = [];
      for (const entry of [...(mastery?.mistakes ?? [])].reverse()) {
        if (entry.questionId !== question.id || entry.correct || entry.given === undefined) continue;
        const text = describeGiven(question, entry.given);
        if (!wrong.includes(text)) wrong.push(text);
        if (wrong.length === 3) break;
      }
      return { question, where, lapses: mastery?.cards?.[question.id]?.lapses ?? 0, wrongAnswers: wrong };
    })
    .sort((a, b) => b.lapses - a.lapses);
}

/**
 * Asks a chat assistant to rewrite questions the learner keeps forgetting so they stick: same idea,
 * same ids, a clearer question and an explanation aimed at the mix-up the wrong answers show.
 * The reply has the same shape as the fix-questions reply, so it imports the same way.
 */
export function slippingPrompt(course: Course, slipping: readonly SlippingQuestion[]): string {
  if (slipping.length === 0) return '';
  const languages = (course.languages && course.languages.length > 0 ? course.languages : [course.language ?? 'en']).map(languageName).join(' and ');
  const items = slipping
    .map(({ question, where, lapses, wrongAnswers }, i) => {
      const wrong = wrongAnswers.length > 0 ? `\nWhat I answered instead: ${wrongAnswers.join('; ')}` : '';
      return `### ${i + 1}. ${where}\nForgotten ${lapses} times after I had learned it.${wrong}\n\`\`\`json\n${JSON.stringify(question, null, 2)}\n\`\`\``;
    })
    .join('\n\n');
  return [
    `You are an experienced teacher. I study the course "${course.title}" with spaced repetition, and the questions below keep slipping: I learn them, then forget them again and again. Rewrite each one so it sticks.`,
    '## How',
    [
      '- First work out why it slips. My wrong answers show what I mix it up with; otherwise look for a look-alike idea, a vague wording or an explanation that only repeats the answer.',
      '- Rewrite the "explanation" so it tackles that mix-up head-on: say what the tempting wrong answer gets wrong, set the right idea against it, and give one short memory hook (a vivid picture, a comparison with something everyday, or a link to an idea I already know). Keep it under 90 words.',
      '- Rewrite the "hint" so it points towards the memory hook without giving the answer away.',
      '- Make the question itself clearer where it is vague, but keep testing exactly the same idea with the same correct answer at the same difficulty. Do not make it easier and do not hint at the answer in the wording.',
      '- Option-based questions: give every option a "rationale" that names the specific mistake behind it.'
    ].join('\n'),
    '## Rules',
    [
      '- Keep every "id", "kind", "skillId" and "variantGroup" exactly as they are, so my review history stays with the question.',
      '- Check the marked answer yourself. If it is wrong, fix it and say so.',
      `- Keep the language of the content (${languages}), including every "i18n" translation; change all languages the same way.`,
      '- Keep the shape of each question: the same fields, valid for its kind.'
    ].join('\n'),
    '## The questions',
    items,
    '## Reply',
    `First one short line per question: why you think it slipped and what you changed. Then ONE \`\`\`json code block with exactly this shape and nothing else in it: {"courseId": "${course.id}", "questions": [ ...every rewritten question, complete... ]}`
  ].join('\n\n');
}
