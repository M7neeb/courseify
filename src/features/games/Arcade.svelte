<script lang="ts">
  // Opens a game once the saved record is loaded, so a game never starts from (or saves over) an
  // empty one.
  import { onMount } from 'svelte';
  import Minesweeper from './Minesweeper.svelte';
  import Sudoku from './Sudoku.svelte';
  import Game2048 from './Game2048.svelte';
  import Memory from './Memory.svelte';
  import WordSearch from './WordSearch.svelte';
  import WordGuess from './WordGuess.svelte';
  import Hangman from './Hangman.svelte';
  import FiveLetters from './FiveLetters.svelte';
  import Blocky from './blocky/Blocky.svelte';
  import DailyCourse from './DailyCourse.svelte';
  import Boss from './Boss.svelte';
  import Duel from './Duel.svelte';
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
{:else if game === 'memory'}
  <Memory />
{:else if game === 'wordsearch'}
  <WordSearch />
{:else if game === 'wordguess'}
  <WordGuess />
{:else if game === 'hangman'}
  <Hangman />
{:else if game === 'five'}
  <FiveLetters />
{:else if game === 'course'}
  <DailyCourse />
{:else if game === 'boss'}
  <Boss />
{:else if game === 'duel'}
  <Duel />
{:else if game === 'blocky'}
  <Blocky />
{:else}
  <Game2048 />
{/if}
