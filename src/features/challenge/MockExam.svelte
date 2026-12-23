<script lang="ts">
  // Mock exam: questions from the whole course against a clock, with no hints and no feedback
  // until the end, then a score, a grade and every mistake with its explanation.
  import { untrack } from 'svelte';
  import { app, displayTitle, getCourse, navigate } from '../../core/state.svelte.ts';
  import { addTrial } from '../../core/homework.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { testCourse } from '../../core/testPlan.ts';
  import { taskName } from '../../ui/homework/plan.ts';
  import { buildMockExam, EXAM_SIZES, examMinutes, examParts, type ExamPart } from '../../core/exercise.ts';
  import { courseSkills } from '../../core/mastery.ts';
  import { entryModuleId } from '../../core/home.ts';
  import { studyContext } from '../../core/studyContext.ts';
  import { getBlockRenderer } from '../../blocks/registry.ts';
  import type { Block, BlockContext, Question } from '../../core/types.ts';
  import MasteryIcon from '../../ui/MasteryIcon.svelte';
  import SourceLinks from '../../ui/homework/SourceLinks.svelte';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { courseId, taskId }: { courseId: string; taskId?: string } = $props();

  // For a school test, only the units it covers.
  let waiting = $state(untrack(() => taskId !== undefined));
  if (untrack(() => taskId)) void loadTasks().catch(() => {}).finally(() => (waiting = false));
  const task = $derived(taskId ? homework.tasks.find((x) => x.id === taskId && x.study?.courseId === courseId) : undefined);

  const course = $derived(getCourse(courseId));
  const part = $derived(course && task?.study ? (testCourse(course, task.study) ?? course) : course);
  const pool = $derived(part ? courseSkills(part).filter((s) => s.lessonId !== null).reduce((n, s) => n + s.questionIds.length, 0) : 0);
  const sizes = $derived(EXAM_SIZES.filter((n, i) => i === 0 || EXAM_SIZES[i - 1]! < pool));
  let wanted = $state<number>(EXAM_SIZES[1]);
  // A small course has no such length: the longest there is.
  const size = $derived(Math.min(wanted, sizes.at(-1)!));
  let seed = $state(Math.floor(Math.random() * 2 ** 31));
  let deadline = $state<number | null>(null);

  const questions = $derived.by<Question[]>(() => {
    const c = part;
    const n = Math.min(size, Math.max(1, pool));
    const s = seed;
    if (!c) return [];
    return untrack(() => buildMockExam(c, s, n));
  });
  const minutes = $derived(examMinutes(questions));
  const block = $derived<Block>({ id: `exam-${courseId}-${seed}`, type: 'quiz', questions });

  const ctx = $derived.by<BlockContext | undefined>(() => {
    if (!course || deadline === null) return undefined;
    return studyContext(courseId, { lessonId: 'exam', itemKind: 'test', moduleId: null }, { inTest: true, onSetContinue: backToCourse, freshRun: true, examDeadline: deadline, onExamDone: keepResult, underGrade: byUnit });
  });

  // With one unit there is nothing to compare.
  let parts = $state.raw<ExamPart[]>([]);

  function keepResult(right: number, total: number, rightIds: readonly string[]) {
    const all = part ? examParts(part, questions, new Set(rightIds)) : [];
    parts = all.length > 1 ? all : [];
    const id = task?.id;
    if (id && total > 0) void changeTasks((all) => addTrial(all, id, right, total)).catch(() => {});
  }

  function backToCourse() {
    if (task) {
      navigate({ name: 'homework', plan: task.id });
      window.scrollTo({ top: 0 });
      return;
    }
    const c = course;
    if (!c) {
      navigate({ name: 'home' });
      return;
    }
    const moduleId = entryModuleId(c, app.progress[courseId]);
    if (moduleId) navigate({ name: 'unit', courseId, moduleId });
    else navigate({ name: 'player', courseId });
    window.scrollTo({ top: 0 });
  }

  function start() {
    deadline = Date.now() + minutes * 60_000;
    window.scrollTo({ top: 0 });
  }

  function again() {
    seed = Math.floor(Math.random() * 2 ** 31);
    deadline = null;
    parts = [];
    window.scrollTo({ top: 0 });
  }
</script>

{#snippet byUnit()}
  {#if parts.length > 0}
    <section class="cf-exam-parts" aria-labelledby="exam-parts">
      <h3 id="exam-parts">{t('exam.byUnit')}</h3>
      <ul class="cf-paper-parts">
        {#each parts as p (p.moduleId)}
          <li data-testid="exam-part">
            <div class="cf-paper-part-head"><strong>{p.title}</strong><span>{t('testplan.score', { right: p.right, total: p.total })}</span></div>
            <span class="cf-progress cf-progress-wide" aria-hidden="true"><span style:width={(p.right / p.total) * 100 + '%'}></span></span>
            {#if p.lessons.length > 0}<p class="cf-small">{t('paper.lookAt')} <SourceLinks sources={p.lessons.map((l) => ({ kind: 'lesson', courseId, lessonId: l.id, title: l.title, questions: [] }))} max={3} /></p>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

<section class="cf-exercise cf-challenge">
  {#if !course}
    <div class="cf-empty">
      <h1>{t('exercise.noCourse')}</h1>
      <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'home' })}>{t('player.back')}</button>
    </div>
  {:else}
    <nav class="cf-breadcrumb" aria-label={t('unit.breadcrumb')}>
      <a href="#/home" aria-label={t('unit.home')}><NavIcon name="home" size={16} /></a>
      <span aria-hidden="true">•</span>
      <button type="button" class="cf-link" onclick={backToCourse}>{task ? taskName(task) : displayTitle(course)}</button>
    </nav>

    <header class="cf-exercise-head">
      <MasteryIcon kind="test" size={40} />
      <div>
        <p class="cf-muted cf-small">{displayTitle(course)}</p>
        <h1>{t('exam.title')}</h1>
      </div>
    </header>

    {#if waiting}
      <p role="status">{t('app.loading')}</p>
    {:else if questions.length === 0}
      <div class="cf-card">
        <p>{t('challenge.empty')}</p>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={backToCourse}>{t(task ? 'testplan.back' : 'challenge.back')}</button>
      </div>
    {:else if deadline === null}
      <div class="cf-card cf-challenge-intro">
        <p>{t(task ? 'testplan.trialIntro' : 'exam.intro')}</p>
        <fieldset class="cf-exam-size">
          <legend>{t('exam.length')}</legend>
          {#each sizes as n (n)}
            <label class="cf-choice"><input type="radio" name="exam-size" value={n} checked={size === n} onchange={() => (wanted = n)} />{t('exam.questions', { n: Math.min(n, pool) })}</label>
          {/each}
        </fieldset>
        <ul class="cf-challenge-points">
          <li>{t('exam.point.time', { n: minutes })}</li>
          <li>{t('exam.point.noHelp')}</li>
          <li>{t('exam.point.results')}</li>
        </ul>
        <div class="cf-actions">
          <button type="button" class="cf-btn cf-btn-primary" onclick={start}>{t('exam.start')}</button>
          <button type="button" class="cf-btn cf-btn-ghost" onclick={backToCourse}>{t(task ? 'testplan.back' : 'challenge.back')}</button>
        </div>
      </div>
    {:else if ctx}
      {@const Renderer = getBlockRenderer('quiz')}
      {#key `${courseId}:${seed}`}
        {#if Renderer}<Renderer {block} {ctx} />{/if}
      {/key}
      <div class="cf-actions">
        <button type="button" class="cf-btn cf-btn-secondary" onclick={again}>{t('exam.again')}</button>
        <button type="button" class="cf-btn cf-btn-ghost" onclick={backToCourse}>{t(task ? 'testplan.back' : 'challenge.back')}</button>
      </div>
    {/if}
  {/if}
</section>
