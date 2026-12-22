<script lang="ts">
  // Minesweeper. Tap to open, hold (or right-click, or the flag switch) to flag, tap a number whose
  // flags are all placed to open around it. The board is saved after every move.
  import { onDestroy, onMount, untrack } from 'svelte';
  import ArcadeHead from './ArcadeHead.svelte';
  import {
    MINES_LEVELS, chord, emptyBoard, isLost, isOver, isWon, minesLeft, minesSize, numbers, reveal, safeSquare, toggleFlag,
    type MinesBoard, type MinesLevel
  } from '../../core/minesweeper.ts';
  import { report } from '../leaderboard/leaderboard.svelte.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { formatTime, recordMines, takeBackMines, type MinesSave } from '../../core/arcade.ts';
  import { arcadeRecord, chess, saveArcade } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const upright = () => typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;

  function fresh(level: MinesLevel, help: boolean): MinesSave {
    const { rows, cols, mines } = minesSize(level, upright());
    return { level, board: emptyBoard(rows, cols, mines), ms: 0, help, undoUsed: false, at: new Date().toISOString() };
  }

  let game = $state<MinesSave>(untrack(() => arcadeRecord().mines.current) ?? fresh('easy', false));
  let flagMode = $state(false);
  let hint = $state<number | null>(null);
  /** The board before the move that hit a mine, for help mode's one take-back. */
  let beforeBoom = $state<MinesBoard | null>(null);
  let result = $state<{ won: boolean; ms: number; newBest: boolean } | null>(null);

  // The clock runs from the first open square until the game ends.
  let resumedAt = Date.now();
  let now = $state(Date.now());
  const running = $derived(game.board.mines.length > 0 && !isOver(game.board));
  const elapsed = $derived(game.ms + (running ? Math.max(0, now - resumedAt) : 0));
  const nums = $derived(numbers(game.board));
  const mineSet = $derived(new Set(game.board.mines));
  const best = $derived(chess.record.arcade?.mines.best[game.level]);

  let ticker: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    ticker = setInterval(() => (now = Date.now()), 250);
    document.addEventListener('visibilitychange', onHide);
  });
  onDestroy(() => {
    clearInterval(ticker);
    document.removeEventListener('visibilitychange', onHide);
    if (running) void persist();
  });
  function onHide() {
    if (document.visibilityState === 'hidden' && running) void persist();
  }

  /** Banks the time played so far into the game. */
  function bank() {
    if (running) game.ms += Math.max(0, Date.now() - resumedAt);
    resumedAt = Date.now();
  }

  async function persist() {
    bank();
    game.at = new Date().toISOString();
    const rec = arcadeRecord();
    await saveArcade({ ...rec, mines: { ...rec.mines, current: $state.snapshot(game) as MinesSave } });
  }

  async function after(next: MinesBoard) {
    if (next === game.board) return;
    const wasRunning = running;
    if (wasRunning) bank();
    else resumedAt = Date.now();
    hint = null;
    game.board = next;
    if (isOver(next)) {
      const { next: rec, newBest } = recordMines(arcadeRecord(), game.level, isWon(next), game.ms, game.help);
      result = { won: isWon(next), ms: game.ms, newBest };
      await saveArcade(rec, true);
      if (result.won && !game.help) void report(`mines.${game.level}`, Math.round(game.ms), { level: game.level, ms: Math.round(game.ms) });
      return;
    }
    await persist();
  }

  function open(i: number) {
    if (isOver(game.board)) return;
    if (flagMode && !game.board.open[i]) return void after(toggleFlag(game.board, i));
    if (game.board.open[i]) return void after(chord(game.board, i));
    const next = reveal(game.board, i);
    if (isLost(next) && game.help && !game.undoUsed) beforeBoom = game.board;
    void after(next);
  }

  function flag(i: number) {
    if (!game.board.open[i]) void after(toggleFlag(game.board, i));
  }

  // Holding a square flags it.
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let held = false;
  function press(i: number, e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    held = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      held = true;
      flag(i);
      navigator.vibrate?.(15);
    }, 380);
  }
  function release() {
    clearTimeout(pressTimer);
  }
  function click(i: number) {
    if (held) {
      held = false;
      return;
    }
    open(i);
  }

  async function takeBack() {
    if (!beforeBoom) return;
    game.board = beforeBoom;
    game.undoUsed = true;
    beforeBoom = null;
    result = null;
    resumedAt = Date.now();
    await saveArcade(takeBackMines(arcadeRecord()));
    await persist();
  }

  function newGame(level = game.level) {
    game = fresh(level, false);
    pendingHelpOff = false;
    result = null;
    hint = null;
    beforeBoom = null;
    resumedAt = Date.now();
    void persist();
  }

  function setHelp(on: boolean) {
    // Help can be switched on in a running game (it then counts as a help game), but switching it
    // off only takes effect in the next game.
    if (on || game.board.mines.length === 0) game.help = on;
    else pendingHelpOff = true;
    if (on) pendingHelpOff = false;
    void persist();
  }
  let pendingHelpOff = $state(false);

  function showSafe() {
    hint = safeSquare(game.board);
  }

  function label(i: number): string {
    const r = Math.floor(i / game.board.cols) + 1;
    const c = (i % game.board.cols) + 1;
    const b = game.board;
    let what: string;
    if (b.open[i]) what = mineSet.has(i) ? t('mines.cell.mine') : nums[i] ? String(nums[i]) : t('mines.cell.empty');
    else if (b.flags[i]) what = t('mines.cell.flag');
    else if (isOver(b) && mineSet.has(i)) what = t('mines.cell.mine');
    else what = t('mines.cell.hidden');
    return t('mines.cell.label', { row: r, col: c, what });
  }
</script>

<section class="cf-arcade cf-mines" data-testid="minesweeper">
  <ArcadeHead title={t('mines.title')} />

  <div class="cf-arcade-levels" role="group" aria-label={t('arcade.level')}>
    {#each MINES_LEVELS as level (level)}
      <button type="button" class="cf-chip" aria-pressed={game.level === level} onclick={() => newGame(level)}>{t('mines.level.' + level)}</button>
    {/each}
  </div>

  <div class="cf-arcade-stats">
    <span class="cf-arcade-stat" data-testid="mines-left">
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 17V3l9 4-9 4" fill="currentColor" /></svg>
      <span class="sr-only">{t('mines.left')}</span>{minesLeft(game.board)}
    </span>
    <span class="cf-arcade-stat cf-arcade-time" data-testid="mines-time">{formatTime(elapsed)}</span>
    {#if best !== undefined}<span class="cf-arcade-best">{t('arcade.best', { time: formatTime(best) })}</span>{/if}
  </div>

  <div class="cf-mines-scroll">
    <div
      class="cf-mines-board"
      class:lost={isLost(game.board)}
      class:won={isWon(game.board)}
      style:--cols={game.board.cols}
      role="group"
      aria-label={t('mines.boardLabel', { rows: game.board.rows, cols: game.board.cols })}
      data-state={isWon(game.board) ? 'won' : isLost(game.board) ? 'lost' : 'playing'}
    >
      {#each game.board.open as isOpen, i (i)}
        {@const mine = mineSet.has(i)}
        {@const over = isOver(game.board)}
        <button
          type="button"
          class="cf-mine-cell"
          class:open={isOpen}
          class:alt={(Math.floor(i / game.board.cols) + (i % game.board.cols)) % 2 === 1}
          class:hint={hint === i}
          class:boom={game.board.exploded === i}
          data-n={isOpen && !mine ? nums[i] : undefined}
          data-i={i}
          aria-label={label(i)}
          oncontextmenu={(e) => { e.preventDefault(); flag(i); }}
          onpointerdown={(e) => press(i, e)}
          onpointerup={release}
          onpointerleave={release}
          onpointercancel={release}
          onclick={() => click(i)}
        >
          {#if game.board.flags[i] && !(over && !mine && isLost(game.board))}
            <svg viewBox="0 0 20 20" class="cf-mine-flag" aria-hidden="true"><path d="M7 16V4l8 3.5L7 11" /><path d="M5 16.5h6" stroke-width="1.8" stroke-linecap="round" fill="none" /></svg>
          {:else if game.board.flags[i]}
            <svg viewBox="0 0 20 20" class="cf-mine-wrong" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" stroke-width="2.4" stroke-linecap="round" /></svg>
          {:else if (isOpen || (over && isLost(game.board))) && mine}
            <svg viewBox="0 0 20 20" class="cf-mine-bomb" aria-hidden="true"><circle cx="10" cy="10" r="5" /><path d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3M4.7 4.7l2 2M13.3 13.3l2 2M15.3 4.7l-2 2M6.7 13.3l-2 2" stroke-width="1.6" stroke-linecap="round" /></svg>
          {:else if isOpen && nums[i]}
            {nums[i]}
          {/if}
        </button>
      {/each}
    </div>
  </div>

  {#if result}
    <div class="cf-arcade-result" role="status" data-testid="mines-result" data-won={result.won}>
      {#if result.won}
        <p class="cf-arcade-result-title">{t('mines.won', { time: formatTime(result.ms) })}</p>
        {#if result.newBest}<p class="cf-arcade-newbest">{t('arcade.newBest')}</p>{:else if game.help}<p class="muted small">{t('arcade.helpNoRecord')}</p>{/if}
      {:else}
        <p class="cf-arcade-result-title">{t('mines.lost')}</p>
      {/if}
      <div class="cf-arcade-result-actions">
        {#if beforeBoom}<button type="button" class="btn primary" onclick={takeBack}>{t('mines.takeBack')}</button>{/if}
        <button type="button" class="btn" class:primary={!beforeBoom} onclick={() => newGame()}>{t('arcade.newGame')}</button>
      </div>
    </div>
  {/if}

  <div class="cf-arcade-controls">
    <button type="button" class="btn cf-mines-flagmode" aria-pressed={flagMode} onclick={() => (flagMode = !flagMode)}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 16V4l8 3.5L7 11" fill="currentColor" /></svg>
      {flagMode ? t('mines.flagOn') : t('mines.flagOff')}
    </button>
    {#if game.help}
      <button type="button" class="btn" onclick={showSafe} disabled={isOver(game.board)}>{t('mines.safe')}</button>
    {/if}
    {#if !result}<button type="button" class="btn" onclick={() => newGame()}>{t('arcade.newGame')}</button>{/if}
  </div>

  <label class="cf-check cf-help-switch">
    <input type="checkbox" role="switch" checked={game.help && !pendingHelpOff} onchange={(e) => setHelp(e.currentTarget.checked)} />
    <span>{t('arcade.help')}</span>
  </label>
  <p class="muted small">{pendingHelpOff ? t('arcade.helpOffNext') : game.help ? t('mines.helpOn') : t('mines.helpOff')}</p>
  <p class="muted small cf-arcade-howto">{t('mines.howto')}</p>
  <LbPanel board={'mines.' + game.level} />
</section>
