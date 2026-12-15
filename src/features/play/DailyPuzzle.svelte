<script lang="ts">
  // The daily puzzle: the same one in every copy of the app, picked from the date. Only the first
  // try of the day counts toward the streak.
  import { onMount } from 'svelte';
  import PuzzleBoard from '../../ui/chess/PuzzleBoard.svelte';
  import { dailyPuzzle, dailyStreak, dayKey, emptyPuzzles, recordDaily, type Puzzle } from '../../core/puzzles.ts';
  import { chess, savePuzzles } from './chessStore.svelte.ts';
  import { loadPuzzleSet } from './puzzleSet.ts';
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { lineShare } from '../../core/dailyChallenge.ts';
  import ShareResult from '../../ui/ShareResult.svelte';

  const today = dayKey();
  let puzzle = $state<Puzzle | null>(null);
  let loadFailed = $state(false);
  let round = $state(0);
  let reveal = $state(false);
  let finished = $state(false);

  const record = $derived(chess.record.puzzles ?? emptyPuzzles());
  const result = $derived(record.daily[today]);
  const streak = $derived(dailyStreak(record.daily, today));
  const dateText = new Date(`${today}T12:00:00Z`).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  // Already played before this visit: playing again changes nothing.
  let replay = $state(false);

  async function load() {
    loadFailed = false;
    try {
      puzzle = dailyPuzzle(await loadPuzzleSet(), today);
      replay = !!result;
    } catch {
      loadFailed = true;
    }
  }
  onMount(() => void load());

  async function mark(r: 'solved' | 'failed') {
    if (chess.record.puzzles?.daily[today]) return;
    await savePuzzles(recordDaily(chess.record.puzzles, today, r));
  }

  function again() {
    replay = true;
    reveal = false;
    finished = false;
    round += 1;
  }
</script>

<div class="cf-puzzles cf-daily">
  <div class="cf-puzzles-board">
    {#if puzzle}
      {#key round}
        <PuzzleBoard
          {puzzle}
          {reveal}
          onmistake={() => void mark('failed')}
          onsolved={() => {
            finished = true;
            void mark('solved');
          }}
          onshown={() => {
            finished = true;
            void mark('failed');
          }}
        />
      {/key}
    {:else if loadFailed}
      <div class="cf-empty" role="alert">
        <p>{t('puzzles.loadFailed')}</p>
        <button type="button" class="btn primary" onclick={() => void load()}>{t('puzzles.retry')}</button>
      </div>
    {:else}
      <div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>{t('puzzles.loading')}</span></div>
    {/if}
  </div>

  <aside class="cf-puzzles-side" aria-label={t('daily.title')}>
    <div class="cf-puzzle-rating">
      <span class="cf-puzzle-rating-label">{t('daily.title')}</span>
      <span class="cf-daily-date">{dateText}</span>
      <span class="cf-puzzle-rating-count" data-testid="daily-streak">{t('daily.streak', { n: streak })}</span>
    </div>
    <p class="cf-puzzle-result" class:good={result === 'solved'} class:bad={result === 'failed'} role="status" data-testid="daily-result">
      {result === 'solved' ? t('daily.solvedToday') : result === 'failed' ? t('daily.failedToday') : t('daily.open')}
    </p>
    {#if replay}<p class="muted small">{t('daily.replayNote')}</p>{/if}
    {#if result}<ShareResult testid="daily-share" text={lineShare(t('daily.title'), today, (result === 'solved' ? t('daily.solvedToday') : t('daily.failedToday')) + (streak > 1 ? ' · ' + t('daily.streak', { n: streak }) : ''), app.settings.uiLanguage, result === 'solved')} />{/if}
    {#if finished && puzzle}
      <p class="muted small">
        {t('puzzles.puzzleRating', { n: puzzle.rating })} ·
        {t('puzzles.source')} <a href={'https://lichess.org/training/' + puzzle.id} target="_blank" rel="noopener noreferrer">lichess.org</a>
      </p>
    {/if}
    <div class="cf-puzzle-actions">
      {#if !finished}
        <button type="button" class="btn" onclick={() => (reveal = true)} disabled={!puzzle || reveal}>{t('puzzles.solution')}</button>
      {:else}
        <button type="button" class="btn" onclick={again}>{t('daily.again')}</button>
      {/if}
      <a class="btn" class:primary={finished} href="#/play/puzzles">{t('daily.more')}</a>
    </div>
  </aside>
</div>
