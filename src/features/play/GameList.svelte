<script lang="ts">
  // Your games against the bots and with friends, newest first, with the result and, once
  // reviewed, your accuracy.
  import BotAvatar from '../../ui/chess/BotAvatar.svelte';
  import RatingStats from './RatingStats.svelte';
  import { botById } from '../../core/bots.ts';
  import { FRIEND } from '../../core/achievements.ts';
  import YouAvatar from '../../ui/chess/YouAvatar.svelte';
  import { reviewGame } from '../../core/review.ts';
  import { START_FEN } from '../../core/chess.ts';
  import { timeLabel } from '../../core/clock.ts';
  import { app } from '../../core/state.svelte.ts';
  import type { SavedGame } from '../../core/types.ts';
  import { chess, deleteGame, isReviewed } from './chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let confirming = $state<string | null>(null);

  const games = $derived([...chess.games].sort((a, b) => (b.startedAt < a.startedAt ? -1 : 1)));
  const stats = $derived.by(() => {
    const done = chess.games.filter((g) => g.result && g.botId !== FRIEND);
    return { won: done.filter((g) => g.result === 'won').length, draw: done.filter((g) => g.result === 'draw').length, lost: done.filter((g) => g.result === 'lost').length };
  });

  // A full review is heavy; remember each game's result until its analysis changes.
  const accuracyCache = new Map<string, { key: number; value: number }>();
  function accuracy(g: SavedGame): number | null {
    if (!isReviewed(g)) return null;
    const key = g.evals?.length ?? 0;
    const hit = accuracyCache.get(g.id);
    if (hit && hit.key === key) return hit.value;
    const value = reviewGame(g.startFen, g.moves, g.evals ?? [], g.startFen === START_FEN).accuracy[g.color];
    accuracyCache.set(g.id, { key, value });
    return value;
  }

  function when(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return iso.slice(0, 10);
    }
  }

  async function remove(id: string) {
    if (confirming !== id) {
      confirming = id;
      return;
    }
    confirming = null;
    await deleteGame(id);
  }
</script>

<RatingStats />

{#if games.length === 0}
  <div class="cf-empty">
    <p>{t('games.empty')}</p>
    <a class="btn primary" href="#/play">{t('bots.choose')}</a>
  </div>
{:else}
  <p class="cf-game-stats">{t('games.stats', stats)} · <a href="#/play/achievements">{t('achievements.title')}</a></p>
  <ul class="cf-game-list">
    {#each games as g (g.id)}
      {@const bot = botById(g.botId)}
      {@const acc = accuracy(g)}
      {#if g.botId === FRIEND}
        {@const names = g.players ?? { w: t('chess.white'), b: t('chess.black') }}
        <li data-result={g.result ? (g.result === 'draw' ? 'draw' : 'friend') : 'playing'} data-kind="friend">
          <span class="cf-friend-pair" aria-hidden="true"><YouAvatar size={28} name={names.w} color="#e8e6e1" ink="#1f1e1c" /><YouAvatar size={28} name={names.b} color="#1f1e1c" /></span>
          <div class="cf-game-info">
            <p class="cf-game-title">
              {t('games.friendVs', { w: names.w, b: names.b })}
              <span class="cf-result" data-result={g.result === 'draw' ? 'draw' : g.result ? 'friend' : 'playing'}>{g.result ? (g.result === 'draw' ? t('games.result.draw') : t('friend.won', { name: g.result === 'won' ? names.w : names.b })) : t('games.result.playing')}</span>
            </p>
            <p class="muted small">
              {when(g.startedAt)} · {t('games.moves', { n: Math.ceil(g.moves.length / 2) })} · {t('friend.title')}
              · {g.time ? timeLabel(g.time) : t('bots.noTimer')}
            </p>
          </div>
          <div class="cf-game-actions">
            {#if g.result}
              <a class="btn primary" href={'#/play/review/' + encodeURIComponent(g.id)}>{isReviewed(g) ? t('games.review') : t('games.analyse')}</a>
            {:else}
              <a class="btn primary" href={'#/play/friend/' + encodeURIComponent(g.id)}>{t('bots.continue')}</a>
            {/if}
            <a class="btn" href={'#/play/analysis/' + encodeURIComponent(g.id)}>{t('play.tab.analysis')}</a>
            <button type="button" class="btn danger" onclick={() => remove(g.id)}>{confirming === g.id ? t('games.deleteConfirm') : t('games.delete')}</button>
          </div>
        </li>
      {:else if bot}
        <li data-result={g.result ?? 'playing'}>
          <BotAvatar {bot} size={40} />
          <div class="cf-game-info">
            <p class="cf-game-title">
              {t('games.vs', { name: bot.name, elo: bot.elo })}
              <span class="cf-result" data-result={g.result ?? 'playing'}>{t('games.result.' + (g.result ?? 'playing'))}</span>
            </p>
            <p class="muted small">
              {when(g.startedAt)} · {t('games.moves', { n: Math.ceil(g.moves.length / 2) })} · {t(g.color === 'w' ? 'chess.white' : 'chess.black')}
              · {g.time ? timeLabel(g.time) : t('bots.noTimer')}
              {#if acc !== null} · {t('games.accuracy', { n: acc.toFixed(1) })}{/if}
              {#if g.ratingChange !== undefined} · {#if g.ratingAfter !== undefined}{g.ratingAfter}&nbsp;{/if}<span class="cf-rating-change" class:up={g.ratingChange > 0} class:down={g.ratingChange < 0}>{g.ratingChange > 0 ? '+' : ''}{g.ratingChange}</span>{/if}
            </p>
          </div>
          <div class="cf-game-actions">
            {#if g.result}
              <a class="btn primary" href={'#/play/review/' + encodeURIComponent(g.id)}>{isReviewed(g) ? t('games.review') : t('games.analyse')}</a>
            {:else}
              <a class="btn primary" href={'#/play/game/' + encodeURIComponent(g.id)}>{t('bots.continue')}</a>
            {/if}
            {#if g.result}<a class="btn" href={'#/play/analysis/' + encodeURIComponent(g.id)}>{t('play.tab.analysis')}</a>{/if}
            <button type="button" class="btn danger" onclick={() => remove(g.id)}>{confirming === g.id ? t('games.deleteConfirm') : t('games.delete')}</button>
          </div>
        </li>
      {/if}
    {/each}
  </ul>
{/if}
