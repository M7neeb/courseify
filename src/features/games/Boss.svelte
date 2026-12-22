<script lang="ts">
  // The weekly boss: the questions you miss most in a course, in one short fight. Every right answer
  // takes one of the boss's hit points; every wrong one costs one of your three hearts. Answers count
  // as practice like anywhere else. A fight can be left at any time.
  import { activeCourses, app, displayTitle } from '../../core/state.svelte.ts';
  import { dayKey } from '../../core/puzzles.ts';
  import { weekStart } from '../../core/goals.ts';
  import { BOSS_HEARTS, BOSS_MIN, bossQuestions, bossesBeaten, hit, lost, recordWin, startFight, won, type BossFight } from '../../core/boss.ts';
  import { dailySeed } from '../../core/dailyChallenge.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import { arcadeRecord, chess, saveArcade } from '../play/chessStore.svelte.ts';
  import { studyRecord } from './studyStore.svelte.ts';
  import ArcadeHead from './ArcadeHead.svelte';
  import type { BlockContext, Course, Question } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  const week = weekStart(dayKey());
  // Which courses have a boss. A fight keeps its own copy of the questions, so answering never
  // changes the one in progress.
  const ready = $derived(
    activeCourses()
      .map((c) => ({ course: c, questions: bossQuestions(c, app.mastery[c.id], app.progress[c.id], dailySeed(c.id, week)) }))
      .filter((x) => x.questions.length >= BOSS_MIN)
      .sort((a, b) => displayTitle(a.course).localeCompare(displayTitle(b.course)))
  );
  const last = studyRecord().course;
  let courseId = $state('');
  $effect.pre(() => {
    if (!ready.some((x) => x.course.id === courseId)) courseId = (ready.find((x) => x.course.id === last) ?? ready[0])?.course.id ?? '';
  });
  const entry = $derived(ready.find((x) => x.course.id === courseId));
  const beatenThisWeek = $derived(chess.record.arcade?.boss?.[week]?.includes(courseId) ?? false);
  const total = $derived(bossesBeaten(chess.record.arcade?.boss));

  let fight = $state<BossFight | null>(null);
  let questions = $state.raw<Question[]>([]);
  // The course of the fight in progress, held apart from the picker so the quiz never rebuilds mid-fight.
  let fightCourse = $state.raw<Course | null>(null);
  let round = $state(0);

  function start() {
    if (!entry) return;
    questions = entry.questions;
    fightCourse = entry.course;
    fight = startFight(questions.length);
    round += 1;
    window.scrollTo({ top: 0 });
  }

  function leave() {
    fight = null;
  }

  async function onAnswer(questionId: string, correct: boolean) {
    if (!fight) return;
    const before = fight;
    fight = hit(before, questionId, correct);
    if (won(fight) && !won(before)) {
      const record = arcadeRecord();
      if (fightCourse) await saveArcade({ ...record, boss: recordWin(record.boss, week, fightCourse.id) }, true);
    }
  }

  const ctx = $derived.by<BlockContext | undefined>(() => {
    if (!fightCourse) return undefined;
    const base = studyContext(fightCourse.id, { lessonId: 'boss', itemKind: 'lesson', moduleId: null }, { freshRun: true, inTest: false, onSetContinue: leave });
    return {
      ...base,
      recordMasteryAttempt: (attempt) => {
        void onAnswer(attempt.questionId, attempt.correct);
        return base.recordMasteryAttempt(attempt);
      }
    };
  });

  const Renderer = getBlockRenderer('quiz');
  const over = $derived(!!fight && (won(fight) || lost(fight)));
</script>

<section class="cf-arcade cf-boss" data-testid="game-boss">
  <ArcadeHead title={t('boss.title')} />

  {#if ready.length === 0}
    <div class="cf-study-empty" data-testid="boss-empty">
      <p>{t('boss.empty', { n: BOSS_MIN })}</p>
      <a class="btn" href="#/home">{t('boss.toCourses')}</a>
    </div>
  {:else if entry}
    {#if !fight}
      <label class="cf-daily-pick">
        <span>{t('cday.course')}</span>
        <select bind:value={courseId} data-testid="boss-course-select">
          {#each ready as x (x.course.id)}<option value={x.course.id}>{displayTitle(x.course)}</option>{/each}
        </select>
      </label>
      <div class="cf-daily-intro">
        <p>{t('boss.intro', { n: entry.questions.length, hearts: BOSS_HEARTS })}</p>
        {#if beatenThisWeek}<p class="cf-arcade-best" data-testid="boss-beaten">{t('boss.beatenWeek')}</p>{/if}
        {#if total > 0}<p class="cf-muted small">{t('boss.total', { n: total })}</p>{/if}
        <button type="button" class="btn primary" data-testid="boss-start" onclick={start}>{beatenThisWeek ? t('boss.again') : t('boss.start')}</button>
      </div>
    {:else}
      <div class="cf-boss-bar" data-testid="boss-bar">
        <div class="cf-boss-hp" role="meter" aria-label={t('boss.hpLabel')} aria-valuemin="0" aria-valuemax={questions.length} aria-valuenow={fight.hp}>
          <span class="cf-boss-hp-label">{t('boss.hp', { n: fight.hp, of: questions.length })}</span>
          <span class="cf-boss-hp-track"><span class="cf-boss-hp-fill" style={`width: ${(fight.hp / questions.length) * 100}%`}></span></span>
        </div>
        <div class="cf-boss-hearts" role="img" aria-label={t('boss.heartsLabel', { n: fight.hearts })} data-testid="boss-hearts" data-hearts={fight.hearts}>
          {#each Array(BOSS_HEARTS) as _, i (i)}
            <svg viewBox="0 0 20 18" width="22" height="20" aria-hidden="true" class:empty={i >= fight.hearts}><path d="M10 17 2.5 9.5a4.6 4.6 0 0 1 6.5-6.5L10 4l1-1a4.6 4.6 0 0 1 6.5 6.5Z" /></svg>
          {/each}
        </div>
      </div>

      {#if over}
        <div class="cf-daily-result" role="status" data-testid="boss-result" data-won={String(won(fight))}>
          <p class="cf-arcade-result-title">{won(fight) ? t('boss.won') : t('boss.lost')}</p>
          <p class="cf-muted small">{won(fight) ? t('boss.wonText') : t('boss.lostText')}</p>
          <div class="cf-arcade-result-actions">
            <button type="button" class="btn primary" onclick={start}>{t('boss.again')}</button>
            <button type="button" class="btn" onclick={leave}>{t('boss.leave')}</button>
          </div>
        </div>
      {:else if Renderer && ctx}
        {#key round}
          <div class="cf-daily-quiz">
            <Renderer block={{ id: `boss-${fightCourse?.id}-${week}`, type: 'quiz', questions }} {ctx} />
          </div>
        {/key}
        <button type="button" class="btn" data-testid="boss-leave" onclick={leave}>{t('boss.leave')}</button>
      {/if}
    {/if}
  {/if}
</section>
