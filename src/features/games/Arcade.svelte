<script lang="ts">
  // Opens Minesweeper, Sudoku or 2048 once the saved record is loaded, so a game never starts from
  // (or saves over) an empty one.
  import { onMount } from 'svelte';
  import Minesweeper from './Minesweeper.svelte';
  import Sudoku from './Sudoku.svelte';
  import Game2048 from './Game2048.svelte';
  import { chess, loadChess } from '../play/chessStore.svelte.ts';
  import type { ArcadeGame } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { game, daily = false }: { game: ArcadeGame; daily?: boolean } = $props();

  onMount(() => void loadChess());
</script>

{#if !chess.loaded}
  <div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>{t('app.loading')}</span></div>
{:else if game === 'minesweeper'}
  <Minesweeper />
{:else if game === 'sudoku'}
  {#key daily}<Sudoku {daily} />{/key}
{:else}
  <Game2048 />
{/if}
