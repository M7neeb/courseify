// The part of a study game that is the same in all four: the round in progress, its clock, saving it
// when the app is hidden or left, help mode, switching course, and recording the end of a round.

import { onDestroy, onMount } from 'svelte';
import { recordStudy, type StudyRound } from '../../core/studyRecord.ts';
import type { StudyGame } from '../../core/studyTerms.ts';
import { noteResult } from '../../core/termFocus.ts';
import { CATALOG_INFO } from '../../core/catalogEntries.ts';
import { report } from '../leaderboard/leaderboard.svelte.ts';
import { courseChoices, saveStudy, startingChoice, studyRecord, type CourseChoice } from './studyStore.svelte.ts';

export interface RoundEnd {
  won: boolean;
  ms: number;
  newBest: boolean;
  moves?: number;
}

export class RoundKeeper {
  round = $state<StudyRound | null>(null);
  end = $state<RoundEnd | null>(null);
  /** Help was turned off during a round: it stays on until the next one. */
  helpOffNext = $state(false);
  now = $state(Date.now());
  readonly choices: CourseChoice[];
  /** Clears what a game keeps on screen for one round (letters typed, a peek used). */
  onNewRound: (() => void) | null = null;
  private resumedAt = Date.now();

  /**
   * `make` builds a new round, or null when the course has too few terms. `started` tells whether the
   * player has done anything yet: leaving a round after that counts it as played and not won.
   */
  constructor(
    readonly game: StudyGame,
    private make: (courseId: string, moduleId: string | undefined, help: boolean) => StudyRound | null,
    private started: (r: StudyRound) => boolean
  ) {
    this.choices = courseChoices(game);
    const saved = studyRecord()[game].current;
    let fresh = false;
    if (saved && this.choices.some((c) => c.id === saved.courseId)) this.round = saved;
    else {
      const first = startingChoice(game, this.choices);
      if (first) this.round = make(first.courseId, first.moduleId, false);
      fresh = !!this.round;
    }
    onMount(() => {
      // A new round is saved straight away, so a reload shows the same one.
      if (fresh) void this.save();
      const ticker = setInterval(() => (this.now = Date.now()), 500);
      const onHide = () => {
        if (document.visibilityState === 'hidden') void this.save();
      };
      document.addEventListener('visibilitychange', onHide);
      return () => {
        clearInterval(ticker);
        document.removeEventListener('visibilitychange', onHide);
      };
    });
    onDestroy(() => void this.save());
  }

  get elapsed(): number {
    if (!this.round) return 0;
    return this.round.ms + (this.end ? 0 : Math.max(0, this.now - this.resumedAt));
  }

  /** Moves the time played so far into the round. */
  private bank() {
    if (this.round && !this.end) this.round.ms += Math.max(0, Date.now() - this.resumedAt);
    this.resumedAt = Date.now();
  }

  /** Saves the round in progress (nothing once it has ended). */
  async save(): Promise<void> {
    if (!this.round || this.end) return;
    this.bank();
    this.round.at = new Date().toISOString();
    const rec = studyRecord();
    const round = $state.snapshot(this.round) as StudyRound;
    // The course being played is the one the next game starts on.
    const next = { ...rec, course: round.courseId, [this.game]: { ...rec[this.game], current: round } };
    if (round.moduleId) next.module = round.moduleId;
    else delete next.module;
    await saveStudy(next);
  }

  /** A new round, from the same course unless another is given. */
  async next(courseId = this.round?.courseId, moduleId = courseId === this.round?.courseId ? this.round?.moduleId : undefined): Promise<void> {
    if (!courseId) return;
    let rec = studyRecord();
    const old = this.round;
    if (old && !this.end && this.started(old)) {
      this.bank();
      rec = recordStudy(rec, this.game, { won: false, help: old.help, ms: old.ms }).next;
    }
    // A new round starts with help off, like every other game.
    const help = false;
    this.helpOffNext = false;
    this.end = null;
    this.onNewRound?.();
    this.round = this.make(courseId, moduleId, help);
    this.resumedAt = Date.now();
    this.now = Date.now();
    rec = { ...rec, course: courseId, module: moduleId };
    if (!moduleId) delete rec.module;
    const current = this.round ? ($state.snapshot(this.round) as StudyRound) : undefined;
    const stats = { ...rec[this.game] };
    if (current) stats.current = current;
    else delete stats.current;
    await saveStudy({ ...rec, [this.game]: stats }, old !== null);
  }

  async finish(won: boolean, extra: { moves?: number; full?: boolean } = {}): Promise<void> {
    const r = this.round;
    if (!r || this.end) return;
    this.bank();
    const { next, newBest } = recordStudy(studyRecord(), this.game, { won, help: r.help, ms: r.ms, ...extra });
    // A word lost in a one-word game is dealt first next time, until it is won without help.
    const word = r.terms.length === 1 ? r.terms[0] : undefined;
    if (word) {
      const missed = { ...next.missed, [r.courseId]: noteResult(next.missed?.[r.courseId], word.id, won, r.help) };
      if (missed[r.courseId]!.length === 0) delete missed[r.courseId];
      next.missed = missed;
      if (Object.keys(missed).length === 0) delete next.missed;
    }
    this.end = { won, ms: r.ms, newBest, ...(extra.moves !== undefined ? { moves: extra.moves } : {}) };
    await saveStudy(next, true);
    // Only courses that come with the app count: everyone has the same terms there.
    if (won && !r.help && CATALOG_INFO.some((c) => c.id === r.courseId)) void report(`study.${this.game}`, 1, { game: this.game });
  }

  /** Help on counts for the whole round at once; off waits for the next round if anything was done. */
  setHelp(on: boolean) {
    const r = this.round;
    if (!r) return;
    if (on) {
      r.help = true;
      this.helpOffNext = false;
    } else if (!this.started(r) || this.end) {
      r.help = false;
      this.helpOffNext = false;
    } else this.helpOffNext = true;
    void this.save();
  }

  /** Marks the round as helped (a hint was used). */
  helped() {
    if (this.round) this.round.help = true;
    this.helpOffNext = false;
  }
}
