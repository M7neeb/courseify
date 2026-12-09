<script lang="ts">
  // The Games page: one card per game. Chess is the only one so far; the others get their own
  // card when they are ready.
  import { onMount } from 'svelte';
  import MiniBoard from '../../ui/chess/MiniBoard.svelte';
  import { START_FEN } from '../../core/chess.ts';
  import { botById } from '../../core/bots.ts';
  import { RATING_POOLS, ratingText, poolRating } from '../../core/rating.ts';
  import { chess, gameFens, loadChess, unfinishedGame } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  onMount(() => void loadChess());

  const waiting = $derived(chess.loaded ? unfinishedGame() : undefined);
  const lastGame = $derived(waiting ?? chess.games.find((g) => g.result));
  const shownFen = $derived(lastGame ? (gameFens(lastGame).at(-1) ?? START_FEN) : START_FEN);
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
        <a class="btn" href="#/play/games">{t('play.tab.games')}</a>
        <a class="btn" href="#/play/endgames">{t('play.tab.endgames')}</a>
        <a class="btn" href="#/play/board">{t('play.tab.board')}</a>
      </div>
    </div>
  </article>
</section>
