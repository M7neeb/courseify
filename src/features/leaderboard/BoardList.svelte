<script lang="ts">
  // One board's ranked rows. The player's own row is marked, and when it is below the list it is
  // pinned underneath, so everyone can see where they stand.
  import { formatHash } from '../../core/router.ts';
  import { t } from '../../i18n/i18n.ts';
  import { formatValue, initials, signed } from './labels.ts';
  import type { BoardPage, BoardRow } from './leaderboard.svelte.ts';

  let { page, board, myId, compact = false, max }: { page: BoardPage; board: string; myId?: string; compact?: boolean; max?: number } = $props();

  const rows = $derived(max ? page.entries.slice(0, max) : page.entries);
  const pinned = $derived(page.me && !rows.some((r) => r.id === page.me!.id) ? page.me : undefined);
  const showSpeed = $derived(board === 'chess');

  function sub(r: BoardRow): string {
    const parts: string[] = [];
    if (showSpeed && r.speed) parts.push(t(`rating.pool.${r.speed}`));
    if (r.change !== undefined && page.period === 'week') parts.push(t('lb.profile.weekChange', { change: signed(r.change) }));
    return parts.join(' · ');
  }
</script>

{#snippet row(r: BoardRow, mine: boolean)}
  <li class="cf-lb-row" class:mine data-rank={r.rank <= 3 ? r.rank : undefined}>
    <a href={formatHash({ name: 'gamer', id: r.id })}>
      <span class="cf-lb-rank">{r.rank}</span>
      <span class="cf-lb-avatar" style:background={r.color} aria-hidden="true">{initials(r.name)}</span>
      <span class="cf-lb-who">
        <span class="cf-lb-name">{#if mine}<span class="cf-lb-you">{t('lb.you') + ' · '}</span>{/if}{r.name}<span class="cf-lb-tag">#{r.tag}</span></span>
        {#if !compact && sub(r)}<span class="cf-lb-sub">{sub(r)}</span>{/if}
      </span>
      <span class="cf-lb-value">{formatValue(board, r.value)}</span>
    </a>
  </li>
{/snippet}

<ol class="cf-lb-list" class:compact>
  {#each rows as r (r.id)}
    {@render row(r, r.id === myId)}
  {/each}
</ol>
{#if pinned}
  <ol class="cf-lb-list cf-lb-pinned" class:compact aria-label={t('lb.you')}>
    {@render row(pinned, true)}
  </ol>
{/if}
