<script lang="ts">
  // The Games page: one card per game. Chess is the only one so far; the others get their own
  // card when they are ready.
  import { onMount } from 'svelte';
  import MiniBoard from '../../ui/chess/MiniBoard.svelte';
  import { START_FEN } from '../../core/chess.ts';
  import { botById } from '../../core/bots.ts';
  import { RATING_POOLS, ratingText, poolRating } from '../../core/rating.ts';
  import { chess, gameFens, loadChess, unfinishedGame } from '../play/chessStore.svelte.ts';
  import { dailyStreak, dayKey } from '../../core/puzzles.ts';
  import { t } from '../../i18n/i18n.ts';

  onMount(() => void loadChess());

  const waiting = $derived(chess.loaded ? unfinishedGame() : undefined);
  const lastGame = $derived(waiting ?? chess.games.find((g) => g.result));
  const shownFen = $derived(lastGame ? (gameFens(lastGame).at(-1) ?? START_FEN) : START_FEN);
  const today = dayKey();
  const daily = $derived(chess.record.puzzles?.daily ?? {});
  const streak = $derived(dailyStreak(daily, today));
  const puzzleRating = $derived(chess.record.puzzles?.rating);
  const pools = $derived(RATING_POOLS.filter((p) => (chess.record.ratings?.[p]?.games ?? 0) > 0));
</script>

<section class="cf-games-hub">
  <h1 class="cf-games-title">{t('games.title')}</h1>

  <article class="cf-game-card" aria-labelledby="cf-card-chess">
    <a class="cf-game-card-board" href={waiting ? '#/play/game/' + encodeURIComponent(waiting.id) : '#/play'} tabindex="-1" aria-hidden="true">
      <MiniBoard fen={shownFen} orientation={lastGame?.color ?? 'w'} />
    </a>
    <div class="cf-game-card-head">
      <h2 id="cf-card-chess">{t('games.chess.title')}</h2>
      <p class="cf-game-card-text">{t('games.chess.text')}</p>
    </div>
    <div class="cf-game-card-body">

      {#if pools.length > 0}
        <dl class="cf-hub-ratings">
          {#each pools as pool (pool)}
            <div>
              <dt>{t('rating.pool.' + pool)}</dt>
              <dd>{ratingText(poolRating(chess.record, pool))}</dd>
            </div>
          {/each}
        </dl>
        {#if puzzleRating}
          <dl class="cf-hub-ratings">
            <div>
              <dt>{t('puzzles.rating')}</dt>
              <dd>{Math.round(puzzleRating.value)}</dd>
            </div>
          </dl>
        {/if}
      {:else if chess.loaded}
        <p class="cf-game-card-note">{t('games.chess.notRated')}</p>
      {/if}

      <div class="cf-game-card-actions">
        {#if waiting}
          <a class="btn primary" href={'#/play/game/' + encodeURIComponent(waiting.id)}>
            {t('games.chess.continue', { name: botById(waiting.botId)?.name ?? '' })}
          </a>
          <a class="btn" href="#/play">{t('games.chess.newGame')}</a>
        {:else}
          <a class="btn primary" href="#/play">{t('games.chess.play')}</a>
        {/if}
        <a class="btn" href="#/play/puzzles">{t('play.tab.puzzles')}</a>
        <a class="btn" href="#/play/friend">{t('friend.title')}</a>
        <a class="btn" href="#/play/analysis">{t('play.tab.analysis')}</a>
        <a class="btn" href="#/play/games">{t('play.tab.games')}</a>
        <a class="btn" href="#/play/endgames">{t('play.tab.endgames')}</a>
        <a class="btn" href="#/play/achievements">{t('achievements.title')}</a>
      </div>
    </div>
  </article>

  <a class="cf-daily-card" href="#/play/daily" data-testid="daily-card">
    <svg class="cf-daily-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2" /><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
    <span class="cf-daily-card-text">
      <strong>{t('daily.title')}</strong>
      <span>{daily[today] === 'solved' ? t('daily.solvedToday') : daily[today] === 'failed' ? t('daily.failedToday') : t('daily.text')}</span>
    </span>
    {#if streak > 0}<span class="cf-daily-card-streak">{t('daily.streak', { n: streak })}</span>{/if}
    <span class="btn" class:primary={!daily[today]}>{daily[today] ? t('daily.view') : t('daily.play')}</span>
  </a>
</section>
