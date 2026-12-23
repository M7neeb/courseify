<script lang="ts">
  // Entries from school: a change leads to its day or its page, a letter opens in place.
  import { dayKey } from '../../core/activity.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import NavIcon from '../NavIcon.svelte';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import type { Entry } from './feed.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `days`: under a heading for each day, for the long list. */
  let { entries, days = false }: { entries: readonly Entry[]; days?: boolean } = $props();
  const today = $derived(dayKey(new Date(clock.now)));
  /** A change names the day it is about; the day it was noticed next to it would only confuse. */
  const about = (e: Entry) => [e.text, days || !e.letter ? '' : dayOf(e.day)].filter(Boolean).join(', ');
  const dayOf = (d: string) => (d === today ? t('homework.today') : dateText(d));
</script>

{#snippet head(e: Entry)}
  <span class="cf-feed-icon" class:plain={!e.subject} style={e.subject ? subjectColor(e.subject) : ''}><NavIcon name={e.icon} size={17} /></span>
  <span class="cf-feed-text"><span class="cf-news-title">{#if e.fresh}<span class="sr-only">{t('news.unread')} </span>{/if}{e.title}</span>{#if about(e)}<span class="cf-muted cf-small">{about(e)}</span>{/if}</span>
{/snippet}

<ul class="cf-news cf-feed">
  {#each entries as e, i (e.id)}
    {#if days && entries[i - 1]?.day !== e.day}<li class="cf-feed-day"><h3>{dayOf(e.day)}</h3></li>{/if}
    <li class:unread={e.fresh} data-testid={e.letter ? 'school-news' : 'school-change'}>
      {#if e.letter}
        {@const n = e.letter}
        <details>
          <summary>{@render head(e)}</summary>
          {#if n.text && n.text !== n.title}<p>{n.text}</p>{/if}
          {#if n.link}<p><a href={n.link} target="_blank" rel="noreferrer">{t('school.openThere')}</a></p>{:else if !n.text}<p class="cf-muted">{t('news.nothingMore')}</p>{/if}
        </details>
      {:else if e.href}<a class="cf-feed-row" href={e.href} target={e.outside ? '_blank' : undefined} rel={e.outside ? 'noreferrer' : undefined}>{@render head(e)}</a>
      {:else}<div class="cf-feed-row">{@render head(e)}</div>{/if}
    </li>
  {/each}
</ul>
