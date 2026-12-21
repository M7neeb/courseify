// What the questionnaires share: a list of statements, each rated from 1 to 5 and saved as you go.

export interface QuestionRun {
  id: string;
  startedAt: string;
  finishedAt?: string;
  /** 1 to 5, by position in the questionnaire's list. */
  answers: (number | null)[];
}

export function startRun(prefix: string, count: number, now: Date, rng: () => number): QuestionRun {
  return { id: `${prefix}-${now.getTime().toString(36)}-${Math.floor(rng() * 1e9).toString(36)}`, startedAt: now.toISOString(), answers: Array.from({ length: count }, () => null) };
}

export function rateAt(run: QuestionRun, index: number, value: number): QuestionRun {
  if (run.finishedAt || index < 0 || index >= run.answers.length || !(value >= 1 && value <= 5)) return run;
  return { ...run, answers: run.answers.map((a, i) => (i === index ? value : a)) };
}

/** The first page with a statement still open, or the last page. */
export function firstOpenPage(run: QuestionRun, perPage: number): number {
  const i = run.answers.findIndex((a) => a === null);
  return Math.floor((i < 0 ? run.answers.length - 1 : i) / perPage);
}

export function finishRun(run: QuestionRun, now: Date): QuestionRun {
  return run.finishedAt || run.answers.some((a) => a === null) ? run : { ...run, finishedAt: now.toISOString() };
}

/**
 * How many of 100 people scored lower. `table` holds that number for every possible total, starting
 * at `lowest`. It stays between 1 and 99, since nobody is above everyone.
 */
export function outOf100(table: readonly number[], lowest: number, total: number): number {
  const i = Math.min(table.length - 1, Math.max(0, Math.round(total) - lowest));
  return Math.min(99, Math.max(1, table[i]));
}
