<script lang="ts">
  // What is different at school in the coming days, in plain sentences.
  import { dayKey } from '../../core/activity.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { schoolChanges } from '../../core/schoolChanges.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { schoolOn } from '../calendar/day.ts';
  import { dayName } from '../homework/days.ts';
  import ChangeText from './ChangeText.svelte';
  import { t } from '../../i18n/i18n.ts';

  /** How many days ahead, today included. */
  let { days = 7 }: { days?: number } = $props();
  const now = $derived(new Date(clock.now));
  const today = $derived(dayKey(now));
  const changes = $derived(schoolChanges(Array.from({ length: days }, (_, i) => dayAfter(today, i)), (d) => schoolOn(d, today), today, timeOf(now)));
</script>

{#if changes.length > 0}
  <section class="cf-changes" aria-labelledby="school-changes" data-testid="school-changes">
    <h3 id="school-changes">{t('changes.title')}</h3>
    <ul>
      {#each changes as c (c.day)}
        <li>
          <a href="#/calendar/{c.day}">{dayName(c.day, today)}</a>
          <span>
            <ChangeText change={c} />
          </span>
        </li>
      {/each}
    </ul>
  </section>
{/if}
