<script lang="ts">
  // What is different on a school day, in plain sentences.
  import type { DayChange } from '../../core/schoolChanges.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { change: c }: { change: DayChange } = $props();
  const names = (list: SchoolLesson[]) => list.map((l) => `${l.subject} (${l.start})`).join(', ');
</script>

{#if c.off}<strong>{t('changes.off')}</strong>
{:else}
  {#if c.starts}<strong>{t('changes.starts', c.starts)}</strong>{/if}
  {#if c.ends}<strong>{t('changes.ends', c.ends)}</strong>{/if}
  {#if c.cancelled.length > 0}{t('changes.cancelled', { lessons: names(c.cancelled) })}{/if}
  {#if c.changed.length > 0}{t('changes.changed', { lessons: names(c.changed) })}{/if}
{/if}
