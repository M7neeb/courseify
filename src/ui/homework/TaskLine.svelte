<script lang="ts">
  // One task with its checkbox, on the Homework page and on Home.
  import type { Snippet } from 'svelte';
  import type { Task } from '../../core/homework.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import PhotoStrip from '../photos/PhotoStrip.svelte';
  import { tickTask } from './tick.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task, when, children }: { task: Task; when?: string; children?: Snippet } = $props();
  const note = $derived([task.kind === 'test' ? t('homework.kind.test') : '', task.text ? task.subject : '', when ?? ''].filter(Boolean).join(', '));
</script>

<div class="cf-task" class:done={!!task.done} class:test={task.kind === 'test'} data-testid="task" style={task.subject ? subjectColor(task.subject) : ''}>
  <label>
    <input type="checkbox" checked={!!task.done} onchange={(e) => void tickTask(task, e.currentTarget.checked)} />
    <span class="cf-task-text"><span>{task.text || task.subject}</span>{#if note}<span class="cf-muted cf-small">{#if task.subject}<span class="cf-dot" aria-hidden="true"></span>{/if}{note}</span>{/if}</span>
  </label>
  {@render children?.()}
  {#if task.photos}<PhotoStrip ids={task.photos} />{/if}
  {#if task.detail || task.link}
    <details class="cf-task-more">
      <summary>{t('homework.more_about')}<span class="sr-only">: {task.text || task.subject}</span></summary>
      {#if task.detail}<p>{task.detail}</p>{/if}
      {#if task.link}<p><a href={task.link} target="_blank" rel="noreferrer">{task.from ? t('homework.openIn', { app: t(`school.app.${task.from}`) }) : t('school.openThere')}</a></p>{/if}
    </details>
  {/if}
</div>
