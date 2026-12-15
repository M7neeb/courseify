// A quiz duel for two people on one phone. Players take turns, each gets their own question, and only
// the first answer to it counts. Nothing from a duel is saved to anyone's progress: the phone's owner
// may be playing against a friend who is not them.

import { buildChallengeSet } from './exercise.ts';
import type { Course, Question } from './types.ts';

export const DUEL_ROUNDS = 5;
/** Fewer rounds than this is not much of a duel. */
export const DUEL_MIN_ROUNDS = 3;

export interface Duel {
  names: [string, string];
  questions: Question[];
  /** Index of the question being played; player turn % 2 answers it. */
  turn: number;
  /** The first answer to each question: true right, false wrong, null not answered yet. */
  results: (boolean | null)[];
  /** Waiting for the phone to be passed to the next player. */
  handoff: boolean;
}

/** An even number of questions, one per turn, at most DUEL_ROUNDS each. Empty if too few. */
export function duelQuestions(course: Course, seed: number): Question[] {
  // One question per skill spreads the duel over the course; small courses need more per skill.
  const want = DUEL_ROUNDS * 2;
  let set: Question[] = [];
  for (const perSkill of [1, 2, 4, want]) {
    set = buildChallengeSet(course, seed, { perSkill, maxSize: want });
    if (set.length >= want) break;
  }
  const rounds = Math.min(DUEL_ROUNDS, Math.floor(set.length / 2));
  return rounds < DUEL_MIN_ROUNDS ? [] : set.slice(0, rounds * 2);
}

export function startDuel(names: [string, string], questions: Question[]): Duel {
  return { names, questions, turn: 0, results: questions.map(() => null), handoff: true };
}

export const player = (duel: Duel): 0 | 1 => (duel.turn % 2) as 0 | 1;

/** The current player is holding the phone. */
export const ready = (duel: Duel): Duel => ({ ...duel, handoff: false });

/** Only the first answer to the current question counts. */
export function answer(duel: Duel, correct: boolean): Duel {
  if (duel.handoff || over(duel) || duel.results[duel.turn] !== null) return duel;
  const results = [...duel.results];
  results[duel.turn] = correct;
  return { ...duel, results };
}

/** On to the other player, once the current question has an answer. */
export function pass(duel: Duel): Duel {
  if (duel.results[duel.turn] === null || over(duel)) return duel;
  return { ...duel, turn: duel.turn + 1, handoff: true };
}

export const answered = (duel: Duel): boolean => duel.results[duel.turn] !== null;

export const over = (duel: Duel): boolean => duel.turn >= duel.questions.length;

export function points(duel: Duel, who: 0 | 1): number {
  return duel.results.filter((r, i) => i % 2 === who && r === true).length;
}

/** The winner once the duel is over: 0 or 1, or null for a draw (or a duel still running). */
export function winner(duel: Duel): 0 | 1 | null {
  if (!over(duel)) return null;
  const a = points(duel, 0);
  const b = points(duel, 1);
  return a === b ? null : a > b ? 0 : 1;
}
