<script lang="ts">
  // The steps of one day in the plan for a test. Today's lead to what has to be done.
  import type { PlanStep } from '../../core/testPlan.ts';
  import NavIcon from '../NavIcon.svelte';
  import { duration } from '../calendar/day.ts';
  import { stepHref } from './plan.ts';
  import TopicStep from './TopicStep.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { steps, courseId, taskId, linked = false }: { steps: PlanStep[]; courseId?: string; taskId?: string; linked?: boolean } = $props();
  const title = (step: PlanStep) => ('title' in step ? step.title : t('testplan.trial'));
  const key = (step: PlanStep) => step.kind + ('lessonId' in step ? step.lessonId : 'topicId' in step ? step.topicId : '');
</script>

<ul class="cf-steps">
  {#each steps as step (key(step))}
    <li class:done={step.done} data-testid="plan-step">
      {#if step.kind === 'topic' || step.kind === 'check'}
        <TopicStep {step} taskId={taskId ?? ''} {linked} />
      {:else}
      {#if linked}<span class="cf-step-mark" aria-hidden="true">{#if step.done}<NavIcon name="check" size={14} />{/if}</span>{/if}
      <span class="cf-step-text">
        {#if linked}<a href={stepHref(step, courseId, taskId)}>{title(step)}</a>{:else}<span>{title(step)}</span>{/if}
        <span class="cf-muted cf-small">{t(`testplan.kind.${step.kind}`)}, {duration(step.minutes)}{#if step.done}<span class="sr-only">, {t('testplan.done')}</span>{/if}</span>
      </span>
      {/if}
    </li>
  {/each}
</ul>
