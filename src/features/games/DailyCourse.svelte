<script lang="ts">
  // The daily course challenge: six questions from a course, the same for everyone with that course
  // today. The first answer to each question makes the day's grid; the quiz still lets a miss be put
  // right, and the answers count as practice like anywhere else.
  import { activeCourses, app, displayTitle } from '../../core/state.svelte.ts';
  import { dayKey } from '../../core/puzzles.ts';
  import { challengeShare, dailyQuestions, dayMarks, dayStreak, markFor, recordDay, score, type DayMark } from '../../core/dailyChallenge.ts';
  import { courseSkills, isMasterable } from '../../core/mastery.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import { arcadeRecord, saveArcade } from '../play/chessStore.svelte.ts';
  import { chess } from '../play/chessStore.svelte.ts';
  import { studyRecord } from './studyStore.svelte.ts';
  import ArcadeHead from './ArcadeHead.svelte';
  import ShareResult from '../../ui/ShareResult.svelte';
  import type { BlockContext, Course } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  const today = dayKey();
  const courses = $derived(activeCourses().filter((c) => courseSkills(c).some(isMasterable)).sort((a, b) => displayTitle(a).localeCompare(displayTitle(b))));
  const last = studyRecord().course;
  let courseId = $state('');
  $effect.pre(() => {
    if (!courses.some((c) => c.id === courseId)) courseId = (courses.find((c) => c.id === last) ?? courses[0])?.id ?? '';
  });
  const course = $derived(courses.find((c) => c.id === courseId));
  const questions = $derived(course ? dailyQuestions(course, today) : []);
  const daily = $derived(chess.record.arcade?.courseDaily);
  const result = $derived(daily?.[today]?.[courseId]);
  const streak = $derived(dayStreak(daily, today));

  let playing = $state(false);
  // First answers of this run, and the questions put right so far.
  let first = new Map<string, DayMark>();
  let solved = new Set<string>();

  function start() {
    first = new Map();
    solved = new Set();
    playing = true;
  }

  async function finish() {
    if (!course) return;
    const marks = dayMarks(questions.map((q) => q.id), first, solved);
    playing = false;
    const record = arcadeRecord();
    await saveArcade({ ...record, courseDaily: recordDay(record.courseDaily, today, course.id, marks) }, true);
    window.scrollTo({ top: 0 });
  }

  const ctx = $derived.by<BlockContext | undefined>(() => {
    if (!course) return undefined;
    const base = studyContext(course.id, { lessonId: 'daily', itemKind: 'lesson', moduleId: null }, { freshRun: true, inTest: false, onSetContinue: () => void finish() });
    return {
      ...base,
      recordMasteryAttempt: (attempt) => {
        if (!first.has(attempt.questionId)) first.set(attempt.questionId, markFor(attempt.correct, attempt.usedHint));
        if (attempt.correct) solved.add(attempt.questionId);
        return base.recordMasteryAttempt(attempt);
      }
    };
  });

  const Renderer = getBlockRenderer('quiz');
</script>

<section class="cf-arcade cf-daily-course" data-testid="game-course">
  <ArcadeHead title={t('cday.title')} />

  {#if courses.length === 0}
    <div class="cf-study-empty" data-testid="daily-empty">
      <p>{t('cday.empty')}</p>
      <a class="btn" href="#/import">{t('study.toImport')}</a>
    </div>
  {:else if course}
    {#if !playing}
      <label class="cf-daily-pick">
        <span>{t('cday.course')}</span>
        <select bind:value={courseId} data-testid="daily-course-select">
          {#each courses as c (c.id)}<option value={c.id}>{displayTitle(c)}</option>{/each}
        </select>
      </label>
    {/if}

    {#if playing && Renderer && ctx}
      <p class="cf-muted">{t('cday.playing', { n: questions.length })}</p>
      <div class="cf-daily-quiz">
        <Renderer block={{ id: `daily-${course.id}-${today}`, type: 'quiz', questions }} {ctx} />
      </div>
    {:else if result}
      <div class="cf-daily-result" data-testid="daily-result">
        <p class="cf-arcade-result-title">{t('cday.score', { n: score(result), of: result.length })}</p>
        <div class="cf-daily-grid" role="img" aria-label={t('cday.gridLabel', { right: score(result), of: result.length })}>
          {#each [...result] as mark, i (i)}<span class="cf-daily-square" data-mark={mark}></span>{/each}
        </div>
        <p class="cf-muted small">{t('cday.legend')}</p>
        {#if streak > 1}<p class="cf-arcade-best">{t('cday.streak', { n: streak })}</p>{/if}
        <ShareResult text={challengeShare(displayTitle(course), today, result, app.settings.uiLanguage)} />
        <p class="cf-muted small">{t('cday.tomorrow')}</p>
        <button type="button" class="btn" data-testid="daily-again" onclick={start}>{t('cday.again')}</button>
      </div>
    {:else}
      <div class="cf-daily-intro">
        <p>{t('cday.intro', { n: questions.length })}</p>
        <button type="button" class="btn primary" data-testid="daily-start" onclick={start}>{t('cday.start')}</button>
      </div>
    {/if}
  {/if}
</section>
