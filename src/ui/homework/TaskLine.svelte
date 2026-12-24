<script lang="ts">
  // One task with its checkbox, on the Homework page and on Home.
  import type { Snippet } from 'svelte';
  import type { Task } from '../../core/homework.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import NavIcon from '../NavIcon.svelte';
  import PhotoStrip from '../photos/PhotoStrip.svelte';
  import { tickTask } from './tick.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task, when, bare = false, children }: { task: Task; when?: string; /** Without the subject, where the whole page is about it. */ bare?: boolean; children?: Snippet } = $props();
  const uid = $props.id();
  let open = $state(false);
  const note = $derived([task.kind === 'test' ? t('homework.kind.test') : '', task.text && !bare ? task.subject : '', when ?? ''].filter(Boolean).join(', '));
</script>

<div class="cf-task" class:done={!!task.done} class:test={task.kind === 'test'} data-testid="task" style={task.subject ? subjectColor(task.subject) : ''}>
  <label>
    <input type="checkbox" checked={!!task.done} onchange={(e) => void tickTask(task, e.currentTarget.checked)} />
    <span class="cf-task-text"><span>{task.text || task.subject}</span>{#if note}<span class="cf-muted cf-small">{#if task.subject && !bare}<span class="cf-dot" aria-hidden="true"></span>{/if}{note}</span>{/if}</span>
  </label>
  {@render children?.()}
  {#if task.detail || task.link}
    {@const label = `${t('homework.more_about')}: ${task.text || task.subject}`}
    <button type="button" class="cf-row-btn cf-task-toggle" aria-expanded={open} aria-controls={open ? `${uid}-more` : undefined} aria-label={label} title={t('homework.more_about')} onclick={() => (open = !open)}><NavIcon name="down" size={18} /></button>
  {/if}
  {#if task.photos}<PhotoStrip ids={task.photos} deck={task.subject} />{/if}
  {#if open}
    <div class="cf-task-more" id="{uid}-more">
      {#if task.detail}<p>{task.detail}</p>{/if}
      {#if task.link}<p><a href={task.link} target="_blank" rel="noreferrer">{task.from ? t('homework.openIn', { app: t(`school.app.${task.from}`) }) : t('school.openThere')}</a></p>{/if}
    </div>
  {/if}
</div>
