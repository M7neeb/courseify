// The weekly boss: a short, hard round made of the questions a learner gets wrong most. The boss has
// one hit point per question; the player has three hearts, and each wrong answer costs one. Only
// questions already answered at least once can be picked, so a new course has no boss yet.

import { indexQuestions } from './mistakes.ts';
import { retrievability } from './srs.ts';
import { shuffle } from './studyGames.ts';
import { seededRng } from './drills.ts';
import type { Course, CourseMastery, CourseProgress, Question } from './types.ts';

export const BOSS_SIZE = 8;
export const BOSS_MIN = 4;
export const BOSS_HEARTS = 3;

/** How badly a question needs work: higher is harder for this learner. */
export function trouble(questionId: string, mastery: CourseMastery | undefined, progress: CourseProgress | undefined, now: Date): number {
  const answer = progress?.answers[questionId];
  const card = mastery?.cards?.[questionId];
  if (!answer && !card) return -1;
  let score = 0;
  if (answer && !answer.correct) score += 3;
  if (answer && answer.attempts > 1) score += 1;
  if (card) {
    score += Math.min(4, card.lapses);
    if (card.confidentMiss) score += 2;
    score += 1 - retrievability(card, now);
  }
  return score;
}

/** The boss's questions: the most troublesome answered ones, in a mixed order. Empty if too few. */
export function bossQuestions(course: Course, mastery: CourseMastery | undefined, progress: CourseProgress | undefined, seed: number, now: Date = new Date()): Question[] {
  const ranked = [...indexQuestions(course).values()]
    .map((loc) => ({ q: loc.question, score: trouble(loc.question.id, mastery, progress, now) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.q.id.localeCompare(b.q.id))
    .slice(0, BOSS_SIZE)
    .map((x) => x.q);
  if (ranked.length < BOSS_MIN) return [];
  return shuffle(ranked, seededRng(seed));
}

export interface BossFight {
  /** Hit points left: questions not yet answered right. */
  hp: number;
  hearts: number;
  /** Questions answered right in this fight. */
  beaten: string[];
}

export const startFight = (size: number): BossFight => ({ hp: size, hearts: BOSS_HEARTS, beaten: [] });

/** One answer. A right answer to a question already beaten does nothing; a wrong one always costs a heart. */
export function hit(fight: BossFight, questionId: string, correct: boolean): BossFight {
  if (fight.hearts === 0 || fight.hp === 0) return fight;
  if (!correct) return { ...fight, hearts: fight.hearts - 1 };
  if (fight.beaten.includes(questionId)) return fight;
  return { ...fight, hp: fight.hp - 1, beaten: [...fight.beaten, questionId] };
}

export const won = (f: BossFight): boolean => f.hp === 0 && f.hearts > 0;
export const lost = (f: BossFight): boolean => f.hearts === 0;

/** Weeks won, by the Monday the week starts on: course id per week. */
export type BossRecord = Record<string, string[]>;

export function recordWin(rec: BossRecord | undefined, week: string, courseId: string): BossRecord {
  const list = rec?.[week] ?? [];
  if (list.includes(courseId)) return { ...(rec ?? {}) };
  const out = { ...(rec ?? {}), [week]: [...list, courseId] };
  // A year of weeks is plenty for the badge count.
  const keep = Object.keys(out).sort().slice(-60);
  return Object.fromEntries(keep.map((k) => [k, out[k]!]));
}

export const bossesBeaten = (rec: BossRecord | undefined): number => Object.values(rec ?? {}).reduce((n, list) => n + list.length, 0);

export function mergeBoss(a: BossRecord | undefined, b: BossRecord | undefined): BossRecord | undefined {
  if (!a || !b) return a ?? b;
  const out: BossRecord = {};
  for (const week of new Set([...Object.keys(a), ...Object.keys(b)])) out[week] = [...new Set([...(a[week] ?? []), ...(b[week] ?? [])])];
  return out;
}

export function readBoss(raw: unknown): BossRecord | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: BossRecord = {};
  for (const [week, list] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(week) && Array.isArray(list) && list.every((x) => typeof x === 'string') && list.length) out[week] = list as string[];
  }
  return Object.keys(out).length ? out : undefined;
}
