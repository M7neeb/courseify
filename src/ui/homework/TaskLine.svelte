<script lang="ts">
  // One task with its checkbox, on the Homework page and on Home.
  import type { Snippet } from 'svelte';
  import type { Task } from '../../core/homework.ts';
  import { tickTask } from './tick.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task, when, children }: { task: Task; when?: string; children?: Snippet } = $props();
  const note = $derived([task.kind === 'test' ? t('homework.kind.test') : '', task.text ? task.subject : '', when ?? ''].filter(Boolean).join(', '));
</script>

<div class="cf-task" class:done={!!task.done} data-testid="task">
  <label>
    <input type="checkbox" checked={!!task.done} onchange={(e) => void tickTask(task, e.currentTarget.checked)} />
    <span class="cf-task-text"><span>{task.text || task.subject}</span>{#if note}<span class="cf-muted cf-small">{note}</span>{/if}</span>
  </label>
  {@render children?.()}
</div>
