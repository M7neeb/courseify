<script lang="ts">
  // Rated puzzles: one after another, close to the player's puzzle rating. The first wrong move
  // fails the puzzle (it can still be finished, unrated); a hint makes the puzzle unrated.
  import { onMount } from 'svelte';
  import PuzzleBoard from '../../ui/chess/PuzzleBoard.svelte';
  import { report } from '../leaderboard/leaderboard.svelte.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { FILTER_THEMES, applyPuzzle, dailyStreak, dayKey, emptyPuzzles, pickPuzzle, type Puzzle } from '../../core/puzzles.ts';
  import { START_RATING } from '../../core/rating.ts';
  import { chess, savePuzzles } from './chessStore.svelte.ts';
  import { loadPuzzleSet } from './puzzleSet.ts';
  import { chessPrefs, setChessPref } from '../../ui/chess/prefs.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let set = $state<Puzzle[] | null>(null);
  let loadFailed = $state(false);
  let theme = $state('');
  let current = $state<Puzzle | null>(null);
  let round = $state(0);
  let outcome = $state<'open' | 'solved' | 'failed'>('open');
  let finished = $state(false);
  let hint = $state(0);
  let reveal = $state(false);
  let change = $state<number | null>(null);
  let rated = $state(true);
  let counted = false;

  const record = $derived(chess.record.puzzles ?? emptyPuzzles());
  const rating = $derived(Math.round(record.rating?.value ?? START_RATING));
  const today = dayKey();
  const dailyDone = $derived(record.daily[today]);
  const streak = $derived(dailyStreak(record.daily, today));

  async function load() {
    loadFailed = false;
    try {
      set = await loadPuzzleSet();
      next();
    } catch {
      loadFailed = true;
    }
  }
  onMount(() => void load());

  function next() {
    if (!set) return;
    current = pickPuzzle(set, { rating, theme: theme || undefined, seen: record.seen }) ?? null;
    outcome = 'open';
    finished = false;
    hint = 0;
    reveal = false;
    change = null;
    rated = true;
    counted = false;
    round += 1;
  }

  async function count(solved: boolean) {
    if (counted || !current) return;
    counted = true;
    rated = hint === 0;
    const result = applyPuzzle(chess.record.puzzles, current, solved, rated, new Date().toISOString());
    change = rated ? result.change : null;
    await savePuzzles(result.next);
    const r = result.next.rating;
    if (rated && r) void report('puzzles', Math.round(r.value), undefined, r.at);
  }

  function pickTheme(next_: string) {
    theme = next_;
    next();
  }

  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
</script>

<div class="cf-puzzles">
  <div class="cf-puzzles-board">
    {#if current}
      {#key round}
        <PuzzleBoard
          puzzle={current}
          {hint}
          {reveal}
          onmistake={() => {
            if (outcome === 'open') outcome = 'failed';
            void count(false);
          }}
          onsolved={() => {
            if (outcome === 'open') outcome = 'solved';
            finished = true;
            void count(true);
          }}
          onshown={() => {
            if (outcome === 'open') outcome = 'failed';
            finished = true;
            void count(false);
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

  <aside class="cf-puzzles-side" aria-label={t('puzzles.panel')}>
    <div class="cf-puzzle-rating">
      <span class="cf-puzzle-rating-label">{t('puzzles.rating')}</span>
      <span class="cf-puzzle-rating-value" data-testid="puzzle-rating">{rating}</span>
      {#if change !== null}
        <span class="cf-rating-change" class:up={change > 0} class:down={change < 0} data-testid="puzzle-change">{signed(change)}</span>
      {/if}
      <span class="cf-puzzle-rating-count">{t('puzzles.solvedCount', { n: record.solved })}</span>
    </div>

    {#if outcome !== 'open'}
      <p class="cf-puzzle-result" class:good={outcome === 'solved'} class:bad={outcome === 'failed'} role="status">
        {outcome === 'solved' ? t('puzzles.resultSolved') : t('puzzles.resultFailed')}
        {#if !rated}<span class="muted small"> · {t('puzzles.unrated')}</span>{/if}
      </p>
    {/if}
    {#if finished && current}
      <p class="muted small">
        {t('puzzles.puzzleRating', { n: current.rating })} ·
        {t('puzzles.source')} <a href={'https://lichess.org/training/' + current.id} target="_blank" rel="noopener noreferrer">lichess.org</a>
      </p>
    {/if}

    <div class="cf-puzzle-actions">
      {#if !finished}
        {#if chessPrefs.puzzleHelp}
          <button type="button" class="btn" onclick={() => (hint = Math.min(2, hint + 1))} disabled={!current || hint >= 2}>{t('puzzles.hint')}</button>
        {/if}
        <button type="button" class="btn" onclick={() => (reveal = true)} disabled={!current || reveal}>{t('puzzles.solution')}</button>
      {/if}
      <button type="button" class="btn" class:primary={finished} onclick={next} disabled={!set}>{t('puzzles.next')}</button>
    </div>

    <fieldset class="cf-puzzle-themes">
      <legend>{t('puzzles.theme.label')}</legend>
      <div class="cf-chips">
        <button type="button" class="cf-chip" aria-pressed={theme === ''} onclick={() => pickTheme('')}>{t('puzzles.theme.all')}</button>
        {#each FILTER_THEMES as th (th)}
          <button type="button" class="cf-chip" aria-pressed={theme === th} onclick={() => pickTheme(th)}>{t('puzzles.theme.' + th)}</button>
        {/each}
      </div>
    </fieldset>

    <label class="cf-check cf-help-switch">
      <input type="checkbox" role="switch" checked={chessPrefs.puzzleHelp} onchange={(e) => setChessPref('puzzleHelp', e.currentTarget.checked)} />
      <span>{t('bots.assist')}</span>
    </label>
    <p class="muted small">{chessPrefs.puzzleHelp ? t('puzzles.helpOn') : t('puzzles.helpOff')}</p>

    <nav class="cf-puzzle-more" aria-label={t('puzzles.more')}>
      <a class="cf-puzzle-link" href="#/play/daily">
        <strong>{t('daily.title')}</strong>
        <span>{dailyDone === 'solved' ? t('daily.solvedToday') : dailyDone === 'failed' ? t('daily.failedToday') : t('daily.open')} · {t('daily.streak', { n: streak })}</span>
      </a>
      <a class="cf-puzzle-link" href="#/play/rush">
        <strong>{t('rush.title')}</strong>
        <span>{t('rush.short')}</span>
      </a>
    </nav>
  </aside>
  <LbPanel board="puzzles" />
</div>
