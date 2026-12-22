<script lang="ts">
  // A study session without a course: ticked off with how it went, which is what the next days are planned by.
  import { dayKey } from '../../core/activity.ts';
  import { logStudy, unlogStudy } from '../../core/homework.ts';
  import { changeTasks, homework } from '../../core/homeworkStore.svelte.ts';
  import type { TopicStep } from '../../core/testPlan.ts';
  import type { StudyLog } from '../../core/types.ts';
  import { duration } from '../calendar/day.ts';
  import NavIcon from '../NavIcon.svelte';
  import { materialFor } from './plan.ts';
  import { t } from '../../i18n/i18n.ts';

  let { step, taskId, linked }: { step: TopicStep; taskId: string; linked: boolean } = $props();
  const topic = $derived(step.kind === 'topic' ? step.topicId : '');
  const title = $derived(step.kind === 'topic' ? step.title : t('topics.check'));
  const kind = $derived(t(step.kind === 'check' ? 'topics.kind.check' : step.repeat ? 'topics.kind.repeat' : 'topics.kind.learn'));
  const task = $derived(homework.tasks.find((x) => x.id === taskId));
  const material = $derived(linked && !step.done && step.kind === 'topic' && task ? materialFor(task.subject, step.title) : []);
  let asking = $state(false);

  function press() {
    if (step.done) void changeTasks((all) => unlogStudy(all, taskId, topic, dayKey(new Date())));
    else asking = !asking;
  }
  function done(went: StudyLog['went']) {
    asking = false;
    void changeTasks((all) => logStudy(all, taskId, topic, went));
  }
</script>

{#if linked}
  <button type="button" class="cf-step-mark cf-step-tick" aria-expanded={step.done ? undefined : asking} aria-label={t(step.done ? 'topics.undo' : 'topics.tick', { topic: title })} onclick={press}><span>{#if step.done}<NavIcon name="check" size={14} />{/if}</span></button>
{/if}
<div class="cf-step-text">
  <span class="cf-step-title">{title}</span>
  <span class="cf-muted cf-small">{kind}, {duration(step.minutes)}{#if step.done}<span class="sr-only">, {t('testplan.done')}</span>{/if}</span>
  {#if asking && !step.done}
    <div class="cf-went" role="group" aria-label={t('topics.went')}>
      <span>{t('topics.went')}</span>
      {#each ['bad', 'ok', 'good'] as const as w (w)}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => done(w)}>{t(`topics.went.${w}`)}</button>{/each}
    </div>
  {/if}
  {#if material.length > 0}<span class="cf-small cf-step-material">{#each material as m (m.link)}<a href={m.link} target="_blank" rel="noreferrer">{m.name}</a>{/each}</span>{/if}
</div>
