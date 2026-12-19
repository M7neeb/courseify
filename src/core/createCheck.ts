// What still stands between the course builder's answers and a good prompt. Errors stop the copy
// (a prompt without a topic produces nothing useful); warnings only point at a likely problem.
// Kept pure so the rules are tested here and the form only shows them.

import { courseIdFor, type PromptSettings } from './promptBuilder.ts';

export const CREATE_STEPS = ['goal', 'material', 'languages', 'structure', 'practice', 'extras', 'review'] as const;
export type CreateStep = (typeof CREATE_STEPS)[number];

export interface CreateIssue {
  step: CreateStep;
  /** The id of the field to focus when the learner wants to fix it. */
  field?: string;
  severity: 'error' | 'warning';
  /** i18n key of the message. */
  key: string;
  vars?: Record<string, string | number>;
}

/** Beyond this a "topic" is usually pasted notes; the material step is the place for those. */
export const TOPIC_MAX = 120;
/** Some chat tools cut messages beyond roughly this many characters. */
export const MATERIAL_LONG = 30_000;
/** More lessons than this rarely fit into a single reply. */
export const SINGLE_REPLY_LESSONS = 12;

export function createIssues(s: PromptSettings, existingCourseIds: readonly string[] = []): CreateIssue[] {
  const issues: CreateIssue[] = [];
  const topic = s.topic.trim();

  if (topic === '') {
    issues.push({ step: 'goal', field: 'create-topic', severity: 'error', key: 'create.issue.topic' });
  } else {
    if (topic.length > TOPIC_MAX) issues.push({ step: 'goal', field: 'create-topic', severity: 'warning', key: 'create.issue.topicLong', vars: { n: TOPIC_MAX } });
    if (!/[\p{L}\p{N}]/u.test(topic)) issues.push({ step: 'goal', field: 'create-topic', severity: 'error', key: 'create.issue.topicLetters' });
    else if (existingCourseIds.includes(courseIdFor(topic))) issues.push({ step: 'goal', field: 'create-topic', severity: 'warning', key: 'create.issue.exists' });
  }

  if (s.purpose === 'exam' && s.examDetails.trim() === '') {
    issues.push({ step: 'goal', field: 'create-exam', severity: 'warning', key: 'create.issue.examDetails' });
  }

  if (s.sourceMode === 'pasted') {
    if (s.material.trim() === '') issues.push({ step: 'material', field: 'create-material', severity: 'error', key: 'create.issue.material' });
    else if (s.material.length > MATERIAL_LONG) issues.push({ step: 'material', field: 'create-material', severity: 'warning', key: 'create.materialLong' });
  }

  if (s.generation === 'single' && !s.autoSize && s.modules * s.lessonsPerModule > SINGLE_REPLY_LESSONS) {
    issues.push({ step: 'structure', severity: 'warning', key: 'create.issue.tooBig', vars: { n: s.modules * s.lessonsPerModule } });
  }

  return issues;
}

/** True when nothing blocks copying the prompt. */
export function canCopy(issues: readonly CreateIssue[]): boolean {
  return !issues.some((i) => i.severity === 'error');
}

/** The steps that have an error, so the step list can mark them. */
export function stepsWithErrors(issues: readonly CreateIssue[]): Set<CreateStep> {
  return new Set(issues.filter((i) => i.severity === 'error').map((i) => i.step));
}

/** Errors that must be fixed before leaving a step with Next. */
export function blockingOn(step: CreateStep, issues: readonly CreateIssue[]): CreateIssue[] {
  return issues.filter((i) => i.step === step && i.severity === 'error');
}
