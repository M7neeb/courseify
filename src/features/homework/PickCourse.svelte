<script lang="ts">
  // A test without anything to learn from yet: the learner's own courses that fit, or a new one made for it.
  import { setStudy, type Task } from '../../core/homework.ts';
  import { changeTasks } from '../../core/homeworkStore.svelte.ts';
  import { coursesFor } from '../../core/courseMatch.ts';
  import { activeCourses, displayTitle } from '../../core/state.svelte.ts';
  import { loadSubjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { newCourseFor } from '../../ui/homework/newCourse.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task }: { task: Task } = $props();
  void loadSubjectNotes().catch(() => {});
  const fitting = $derived(coursesFor(task, activeCourses().filter((c) => c.modules.length > 0)).slice(0, 3));

  const learnWith = (courseId: string, moduleIds: string[]) => changeTasks((all) => setStudy(all, task.id, { courseId, moduleIds }));
</script>

{#if task.detail}<p>{task.detail}</p>{/if}
{#if task.link}<p><a href={task.link} target="_blank" rel="noreferrer">{t('school.openThere')}</a></p>{/if}
{#if fitting.length > 0}
  <section class="cf-homework-day" aria-labelledby="pick-course">
    <h2 id="pick-course">{t('testplan.fits')}</h2>
    <p class="cf-muted">{t('testplan.fitsHint')}</p>
    <ul class="cf-fits">
      {#each fitting as c (c.id)}
        <li><span class="cf-task-text"><strong>{displayTitle(c)}</strong><span class="cf-muted cf-small">{t(c.modules.length === 1 ? 'home.unitsOne' : 'home.unitsMany', { n: c.modules.length })}</span></span><button type="button" class="cf-btn cf-btn-primary" aria-label={t('testplan.learnWith', { course: displayTitle(c) })} onclick={() => learnWith(c.id, c.modules.map((m) => m.id))}>{t('testplan.makePlan')}</button></li>
      {/each}
    </ul>
  </section>
{/if}
<section class="cf-homework-day" aria-labelledby="new-course">
  <h2 id="new-course">{t(fitting.length > 0 ? 'testplan.orNew' : 'testplan.needCourse')}</h2>
  <p>{t('testplan.newHint')}</p>
  <div class="cf-actions">
    <button type="button" class="cf-btn" class:cf-btn-primary={fitting.length === 0} class:cf-btn-secondary={fitting.length > 0} onclick={() => newCourseFor(task)}>{t('testplan.create')}</button>
    <a class="cf-btn cf-btn-ghost" href="#/calendar/{task.due}">{t('testplan.pickSelf')}</a>
  </div>
</section>
