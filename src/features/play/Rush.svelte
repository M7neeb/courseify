<script lang="ts">
  // Puzzle Rush: puzzles one after another, getting harder. A mistake moves on to the next
  // puzzle and counts as a strike; three strikes, or the clock, end the run.
  import { onDestroy, onMount } from 'svelte';
  import PuzzleBoard from '../../ui/chess/PuzzleBoard.svelte';
  import { report } from '../leaderboard/leaderboard.svelte.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { RUSH_MODES, emptyPuzzles, pickRush, recordRush, type Puzzle } from '../../core/puzzles.ts';
  import type { RushMode } from '../../core/types.ts';
  import { chess, savePuzzles } from './chessStore.svelte.ts';
  import { loadPuzzleSet } from './puzzleSet.ts';
  import { t } from '../../i18n/i18n.ts';

  const LIMIT_MS: Record<RushMode, number | null> = { three: 180_000, five: 300_000, survival: null };
  const STRIKES = 3;

  let set = $state<Puzzle[] | null>(null);
  let loadFailed = $state(false);
  let phase = $state<'pick' | 'run' | 'over'>('pick');
  let mode = $state<RushMode>('three');
  let current = $state<Puzzle | null>(null);
  let round = $state(0);
  let score = $state(0);
  let strikes = $state(0);
  let results = $state<boolean[]>([]);
  let left = $state<number | null>(null);
  let endReason = $state<'time' | 'strikes' | 'quit'>('strikes');
  let previousBest = $state(0);
  let used = new Set<string>();
  let index = 0;
  let deadline = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let moving = false;

  const record = $derived(chess.record.puzzles ?? emptyPuzzles());

  async function load() {
    loadFailed = false;
    try {
      set = await loadPuzzleSet();
    } catch {
      loadFailed = true;
    }
  }
  onMount(() => void load());
  // The pause before the next puzzle; a run that ends or restarts must not get the old one's puzzle.
  let nextTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => {
    clearInterval(timer);
    clearTimeout(nextTimer);
  });

  function start(m: RushMode) {
    if (!set) return;
    clearTimeout(nextTimer);
    mode = m;
    previousBest = record.rush[m]?.best ?? 0;
    used = new Set();
    index = 0;
    score = 0;
    strikes = 0;
    results = [];
    moving = false;
    phase = 'run';
    nextPuzzle();
    const limit = LIMIT_MS[m];
    clearInterval(timer);
    if (limit !== null) {
      deadline = performance.now() + limit;
      left = limit;
      timer = setInterval(() => {
        left = Math.max(0, deadline - performance.now());
        if (left === 0) void end('time');
      }, 200);
    } else {
      left = null;
    }
  }

  function nextPuzzle() {
    if (!set) return;
    current = pickRush(set, index, used);
    used.add(current.id);
    index += 1;
    round += 1;
    moving = false;
  }

  function after(ms: number) {
    moving = true;
    clearTimeout(nextTimer);
    nextTimer = setTimeout(() => {
      if (phase === 'run') nextPuzzle();
    }, ms);
  }

  function solved() {
    if (phase !== 'run' || moving) return;
    score += 1;
    results = [...results, true];
    after(350);
  }

  function mistake() {
    if (phase !== 'run' || moving) return;
    strikes += 1;
    results = [...results, false];
    if (strikes >= STRIKES) void end('strikes');
    else after(700);
  }

  async function end(reason: 'time' | 'strikes' | 'quit') {
    if (phase !== 'run') return;
    clearInterval(timer);
    clearTimeout(nextTimer);
    endReason = reason;
    phase = 'over';
    await savePuzzles(recordRush(chess.record.puzzles, mode, score, new Date().toISOString()));
    if (score > 0) void report(`rush.${mode}`, score, { score });
  }

  const clock = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
</script>

{#if phase === 'pick'}
  <div class="cf-rush-pick">
    <h2 class="cf-section-title">{t('rush.title')}</h2>
    <p class="muted">{t('rush.text')}</p>
    {#if loadFailed}
      <div class="cf-empty" role="alert">
        <p>{t('puzzles.loadFailed')}</p>
        <button type="button" class="btn primary" onclick={() => void load()}>{t('puzzles.retry')}</button>
      </div>
    {/if}
    <ul class="cf-rush-modes">
      {#each RUSH_MODES as m (m)}
        <li>
          <button type="button" class="cf-rush-mode" onclick={() => start(m)} disabled={!set}>
            <strong>{t('rush.mode.' + m)}</strong>
            <span>{record.rush[m] ? t('rush.best', { n: record.rush[m]?.best ?? 0 }) : t('rush.noBest')}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if !set && !loadFailed}
      <div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>{t('puzzles.loading')}</span></div>
    {/if}
  </div>
{:else}
  <div class="cf-rush" data-phase={phase}>
    <div class="cf-rush-board">
      {#if current}
        {#key round}
          <PuzzleBoard puzzle={current} delay={250} onsolved={solved} onmistake={mistake} />
        {/key}
      {/if}
    </div>
    <aside class="cf-rush-side" aria-label={t('rush.title')}>
      <div class="cf-rush-stats">
        <div class="cf-rush-score">
          <span class="cf-rush-label">{t('rush.score')}</span>
          <span class="cf-rush-value" data-testid="rush-score">{score}</span>
        </div>
        <div class="cf-rush-clock" class:low={left !== null && left < 20_000}>
          <span class="cf-rush-label">{left === null ? t('rush.mode.survival') : t('rush.time')}</span>
          <span class="cf-rush-value">{left === null ? '–' : clock(left)}</span>
        </div>
      </div>
      <div class="cf-rush-strikes" aria-label={t('rush.mistakes') + ': ' + strikes + '/' + STRIKES}>
        {#each Array.from({ length: STRIKES }, (_, i) => i) as i (i)}
          <svg class="cf-strike" class:used={i < strikes} viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          </svg>
        {/each}
      </div>
      <ol class="cf-rush-results" aria-label={t('rush.results')}>
        {#each results as ok, i (i)}
          <li class:ok aria-label={ok ? t('chess.solved') : t('puzzles.resultFailed')}>{i + 1}</li>
        {/each}
      </ol>

      {#if phase === 'over'}
        <div class="cf-rush-over" role="status">
          <p class="cf-rush-over-reason">{endReason === 'time' ? t('rush.timeUp') : endReason === 'strikes' ? t('rush.threeStrikes') : t('rush.ended')}</p>
          <p class="cf-rush-over-score" data-testid="rush-final">{score}</p>
          <p class="muted">{score > previousBest ? t('rush.newBest') : t('rush.best', { n: previousBest })}</p>
          <div class="cf-puzzle-actions">
            <button type="button" class="btn primary" onclick={() => start(mode)}>{t('rush.again')}</button>
            <button type="button" class="btn" onclick={() => (phase = 'pick')}>{t('rush.otherMode')}</button>
          </div>
        </div>
      {:else}
        <button type="button" class="btn" onclick={() => void end('quit')}>{t('rush.quit')}</button>
      {/if}
    </aside>
    <LbPanel board={'rush.' + mode} link={phase === 'over'} />
  </div>
{/if}
