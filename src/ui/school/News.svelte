<script lang="ts">
  // What the school and its teachers wrote, newest first. Each opens in place.
  import { dayKey } from '../../core/activity.ts';
  import type { SchoolNews } from '../../core/school/types.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  let { news }: { news: readonly SchoolNews[] } = $props();
  const today = $derived(dayKey(new Date(clock.now)));
  const day = (d: string) => (d === today ? t('homework.today') : dateText(d));
</script>

<ul class="cf-news">
  {#each news as n (n.id)}
    <li class:unread={n.unread} data-testid="school-news">
      <details>
        <summary><span class="cf-news-title">{#if n.unread}<span class="sr-only">{t('news.unread')} </span>{/if}{n.title}</span><span class="cf-muted cf-small">{[n.from, day(n.day)].filter(Boolean).join(', ')}</span></summary>
        {#if n.text && n.text !== n.title}<p>{n.text}</p>{/if}
        {#if n.link}<p><a href={n.link} target="_blank" rel="noreferrer">{t('school.openThere')}</a></p>{:else if !n.text}<p class="cf-muted">{t('news.nothingMore')}</p>{/if}
      </details>
    </li>
  {/each}
</ul>
