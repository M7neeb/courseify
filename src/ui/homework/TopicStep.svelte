<script lang="ts">
  // A study session without a course: ticked off with how it went, which is what the next days are planned by.
  import { dayKey } from '../../core/activity.ts';
  import { logStudy, unlogStudy } from '../../core/homework.ts';
  import { changeTasks, homework } from '../../core/homeworkStore.svelte.ts';
  import type { TopicStep } from '../../core/testPlan.ts';
  import type { StudyLog } from '../../core/types.ts';
  import { focus, startFocus } from '../../core/focusStore.svelte.ts';
  import { navigate } from '../../core/state.svelte.ts';
  import HowWasIt from './HowWasIt.svelte';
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
  let asked = $state(false);
  /** Its timer has run out, here or on the timer page. */
  const timed = $derived(focus.ended?.step?.task === taskId && focus.ended.step.topic === topic);
  const asking = $derived(asked || timed);

  function press() {
    if (step.done) void changeTasks((all) => unlogStudy(all, taskId, topic, dayKey(new Date())));
    else asked = !asked;
  }
  function done(went: StudyLog['went']) {
    asked = false;
    if (timed) focus.ended = null;
    void changeTasks((all) => logStudy(all, taskId, topic, went));
  }

  function start() {
    focus.subject = task?.subject ?? '';
    startFocus(Math.max(10, step.minutes), 'work', { task: taskId, topic, title });
    navigate({ name: 'focus' });
  }
</script>

{#if linked}
  <button type="button" class="cf-step-mark cf-step-tick" aria-expanded={step.done ? undefined : asking} aria-label={t(step.done ? 'topics.undo' : 'topics.tick', { topic: title })} onclick={press}><span>{#if step.done}<NavIcon name="check" size={14} />{/if}</span></button>
{/if}
<div class="cf-step-text">
  <span class="cf-step-title">{title}</span>
  <span class="cf-muted cf-small">{kind}, {duration(step.minutes)}{#if step.done}<span class="sr-only">, {t('testplan.done')}</span>{/if}</span>
  {#if asking && !step.done}
    <HowWasIt onpick={done} />
  {/if}
  {#if linked && !step.done && !asking && !focus.run}<span><button type="button" class="cf-link cf-step-start" aria-label={t('topics.timerFor', { topic: title })} onclick={start}>{t('topics.timer')}</button></span>{/if}
  {#if material.length > 0}<span class="cf-small cf-step-material">{#each material as m (m.link)}<a href={m.link} target="_blank" rel="noreferrer">{m.name}</a>{/each}</span>{/if}
</div>
