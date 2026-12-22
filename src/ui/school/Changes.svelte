<script lang="ts">
  // What is different at school in the coming days, in plain sentences.
  import { dayKey } from '../../core/activity.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { timeOf } from '../../core/school/text.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { schoolChanges } from '../../core/schoolChanges.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { schoolOn } from '../calendar/day.ts';
  import { dayName } from '../homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  const DAYS = 7;
  const now = $derived(new Date(clock.now));
  const today = $derived(dayKey(now));
  const changes = $derived(schoolChanges(Array.from({ length: DAYS }, (_, i) => dayAfter(today, i)), (d) => schoolOn(d, today), today, timeOf(now)));
  const names = (list: SchoolLesson[]) => list.map((l) => `${l.subject} (${l.start})`).join(', ');
</script>

{#if changes.length > 0}
  <section class="cf-changes" aria-labelledby="school-changes" data-testid="school-changes">
    <h3 id="school-changes">{t('changes.title')}</h3>
    <ul>
      {#each changes as c (c.day)}
        <li>
          <a href="#/calendar/{c.day}">{dayName(c.day, today)}</a>
          <span>
            {#if c.off}<strong>{t('changes.off')}</strong>
            {:else}
              {#if c.starts}<strong>{t('changes.starts', c.starts)}</strong>{/if}
              {#if c.ends}<strong>{t('changes.ends', c.ends)}</strong>{/if}
              {#if c.cancelled.length > 0}{t('changes.cancelled', { lessons: names(c.cancelled) })}{/if}
              {#if c.changed.length > 0}{t('changes.changed', { lessons: names(c.changed) })}{/if}
            {/if}
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}
