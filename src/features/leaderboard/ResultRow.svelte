<script lang="ts">
  // One finished game in a list: a chess game against a bot, or a result in another game.
  import { formatHash } from '../../core/router.ts';
  import { t } from '../../i18n/i18n.ts';
  import { boardDef } from '../../core/leaderboard/boards.ts';
  import type { Detail } from '../../core/leaderboard/queue.ts';
  import { formatValue, fullName, initials, signed, whenAgo } from './labels.ts';

  let {
    board,
    value,
    at,
    detail,
    player,
    lang
  }: { board: string; value: number; at: string; detail: Detail; player?: { id: string; name: string; tag: string; color: string }; lang: string } = $props();

  const isChess = $derived(boardDef(board)?.group === 'chess' && typeof detail.bot === 'string');
  const outcome = $derived(isChess && (detail.result === 'won' || detail.result === 'lost' || detail.result === 'draw') ? (detail.result as string) : 'won');
  const change = $derived(typeof detail.change === 'number' ? detail.change : undefined);
</script>

<li class="cf-lb-result" data-outcome={isChess ? outcome : 'score'}>
  <span class="cf-lb-strip" aria-hidden="true"></span>
  {#if player}
    <a class="cf-lb-avatar small" style:background={player.color} href={formatHash({ name: 'gamer', id: player.id })} aria-label={`${player.name}#${player.tag}`}>{initials(player.name)}</a>
  {/if}
  <span class="cf-lb-result-text">
    <span class="cf-lb-result-title">
      {#if player}<a href={formatHash({ name: 'gamer', id: player.id })}>{player.name}<span class="cf-lb-tag">#{player.tag}</span></a> · {/if}
      {isChess ? t('lb.vs', { bot: String(detail.bot), elo: String(detail.elo ?? '') }) : fullName(board)}
    </span>
    <span class="cf-lb-result-sub">{isChess ? fullName(board) + ' · ' : ''}{whenAgo(at, lang)}</span>
  </span>
  <span class="cf-lb-result-end">
    {#if isChess}
      <span class="cf-lb-outcome">{t('lb.result.' + outcome)}</span>
      {#if change !== undefined}<span class="cf-lb-change" class:up={change > 0} class:down={change < 0}>{signed(change)}</span>{/if}
    {:else}
      <span class="cf-lb-outcome">{formatValue(board, value)}</span>
    {/if}
  </span>
</li>
