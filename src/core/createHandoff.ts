// Takes what is known about a test along to "Create a course". For this visit only.

import type { PromptSettings } from './promptBuilder.ts';

export type CreateStart = Pick<PromptSettings, 'topic' | 'subject' | 'examDetails' | 'context'> & Partial<Pick<PromptSettings, 'sourceMode' | 'material'>>;

let waiting: CreateStart | null = null;

export function handOver(start: CreateStart): void {
  waiting = start;
}

/** Counts once: the next visit opens the form as it was left. */
export function takeOver(): CreateStart | null {
  const start = waiting;
  waiting = null;
  return start;
}
