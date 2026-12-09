<script lang="ts">
  // The Chess section: play the bots, puzzles, review games, endgame drills and a free board.
  import { onMount } from 'svelte';
  import BotPicker from './BotPicker.svelte';
  import BotGame from './BotGame.svelte';
  import GameList from './GameList.svelte';
  import GameReview from './GameReview.svelte';
  import Endgames from './Endgames.svelte';
  import EndgameDrill from './EndgameDrill.svelte';
  import FreeBoard from './FreeBoard.svelte';
  import Puzzles from './Puzzles.svelte';
  import Rush from './Rush.svelte';
  import DailyPuzzle from './DailyPuzzle.svelte';
  import BoardSettings from '../../ui/chess/BoardSettings.svelte';
  import { chess, loadChess } from './chessStore.svelte.ts';
  import { loadEngine } from '../../ui/chess/stockfish.ts';
  import { loadSounds } from '../../ui/chess/chessSounds.ts';
  import type { ChessView } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { view = 'bots', id }: { view?: ChessView; id?: string } = $props();

  onMount(() => {
    void loadChess();
    // Start fetching the engine right away, so the first bot move does not wait for it.
    void loadEngine();
    void loadSounds();
  });

  const tabs: { view: ChessView; href: string; key: string }[] = [
    { view: 'bots', href: '#/play', key: 'play.tab.bots' },
    { view: 'puzzles', href: '#/play/puzzles', key: 'play.tab.puzzles' },
    { view: 'games', href: '#/play/games', key: 'play.tab.games' },
    { view: 'endgames', href: '#/play/endgames', key: 'play.tab.endgames' },
    { view: 'board', href: '#/play/board', key: 'play.tab.board' }
  ];
  const tabOf = (v: ChessView): ChessView => (v === 'game' ? 'bots' : v === 'review' ? 'games' : v === 'endgame' ? 'endgames' : v === 'rush' || v === 'daily' ? 'puzzles' : v);
</script>

<section class="stack cf-chess-section" data-view={view}>
  <div class="page-head cf-chess-head">
    <div class="page-title-group">
      <a class="cf-games-back" href="#/games">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        {t('games.back')}
      </a>
      <h1>{t('play.title')}</h1>
    </div>
    <BoardSettings />
  </div>

  <div class="cf-chess-tabbar">
    <nav class="cf-chess-tabs" aria-label={t('play.tabsLabel')}>
      {#each tabs as tab (tab.view)}
        <a href={tab.href} class:active={tabOf(view) === tab.view} aria-current={tabOf(view) === tab.view ? 'page' : undefined}>{t(tab.key)}</a>
      {/each}
    </nav>
  </div>

  {#if !chess.loaded}
    <div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>{t('app.loading')}</span></div>
  {:else if view === 'game' && id}
    {#key id}<BotGame {id} />{/key}
  {:else if view === 'review' && id}
    {#key id}<GameReview {id} />{/key}
  {:else if view === 'games'}
    <GameList />
  {:else if view === 'endgames'}
    <Endgames />
  {:else if view === 'endgame' && id}
    {#key id}<EndgameDrill {id} />{/key}
  {:else if view === 'puzzles'}
    <Puzzles />
  {:else if view === 'rush'}
    <Rush />
  {:else if view === 'daily'}
    <DailyPuzzle />
  {:else if view === 'board'}
    <FreeBoard />
  {:else}
    <BotPicker />
  {/if}
</section>
