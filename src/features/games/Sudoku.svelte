<script lang="ts">
  // Sudoku, by level or the daily one. Pick a square, then a number. Notes mode writes small pencil
  // marks. Without help mistakes show only once the grid is full; with help they show at once.
  import { onDestroy, onMount, untrack } from 'svelte';
  import ArcadeHead from './ArcadeHead.svelte';
  import { typingIn } from '../../ui/keys.ts';
  import { app } from '../../core/state.svelte.ts';
  import { lineShare } from '../../core/dailyChallenge.ts';
  import ShareResult from '../../ui/ShareResult.svelte';
  import { PEERS, SUDOKU_LEVELS, clearNotes, dailySudoku, makeSudoku, type SudokuLevel } from '../../core/sudoku.ts';
  import { report } from '../leaderboard/leaderboard.svelte.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { formatTime, recordSudoku, type SudokuSave } from '../../core/arcade.ts';
  import { dayKey } from '../../core/puzzles.ts';
  import { arcadeRecord, chess, saveArcade } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { daily = false }: { daily?: boolean } = $props();

  const today = dayKey();
  /** Square indexes box by box, so the grid can be drawn as nine 3 by 3 boxes. */
  const BOXES = Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3)));
  // The screen is rebuilt when this changes, so reading it once is enough.
  const isDaily = untrack(() => daily);

  function fresh(level: SudokuLevel, help: boolean): SudokuSave {
    const { puzzle, solution } = isDaily ? dailySudoku(today) : makeSudoku(level);
    return { level, ...(isDaily ? { day: today } : {}), puzzle, solution, values: [...puzzle], notes: Array(81).fill(0), ms: 0, help, at: new Date().toISOString() };
  }

  function saved(): SudokuSave | undefined {
    const rec = arcadeRecord().sudoku;
    if (!isDaily) return rec.current;
    return rec.currentDaily?.day === today ? rec.currentDaily : undefined;
  }

  const solvedToday = $derived(isDaily ? chess.record.arcade?.sudoku.daily[today] : undefined);
  let game = $state<SudokuSave>(untrack(saved) ?? fresh(isDaily ? 'medium' : 'easy', false));
  let selected = $state<number | null>(null);
  let notesMode = $state(false);
  let checked = $state(false);
  let result = $state<{ ms: number; newBest: boolean } | null>(null);
  let pendingLevel = $state<SudokuLevel | null>(null);
  let history: { values: number[]; notes: number[] }[] = [];

  let resumedAt = Date.now();
  let now = $state(Date.now());
  const done = $derived(result !== null || (isDaily && !!solvedToday && !saved()));
  const running = $derived(!done);
  const elapsed = $derived(game.ms + (running ? Math.max(0, now - resumedAt) : 0));
  const best = $derived(isDaily ? undefined : chess.record.arcade?.sudoku.best[game.level]);
  const filled = $derived(game.values.every(Boolean));
  const wrong = $derived(new Set(game.values.flatMap((v, i) => (v && v !== game.solution[i] ? [i] : []))));
  const showWrong = $derived(game.help || checked);
  const started = $derived(game.values.some((v, i) => v !== game.puzzle[i]) || game.notes.some(Boolean));
  const remaining = $derived(Array.from({ length: 10 }, (_, d) => 9 - game.values.filter((v) => v === d).length));

  let ticker: ReturnType<typeof setInterval> | undefined;
  onMount(() => {
    ticker = setInterval(() => (now = Date.now()), 500);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('keydown', onKey);
  });
  onDestroy(() => {
    clearInterval(ticker);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('keydown', onKey);
    if (running && started) void persist();
  });
  function onHide() {
    if (document.visibilityState === 'hidden' && running) void persist();
  }

  function bank() {
    if (running) game.ms += Math.max(0, Date.now() - resumedAt);
    resumedAt = Date.now();
  }

  async function persist() {
    bank();
    game.at = new Date().toISOString();
    const rec = arcadeRecord();
    const snap = $state.snapshot(game) as SudokuSave;
    await saveArcade({ ...rec, sudoku: { ...rec.sudoku, ...(isDaily ? { currentDaily: snap } : { current: snap }) } });
  }

  function remember() {
    history.push({ values: [...game.values], notes: [...game.notes] });
    if (history.length > 200) history.shift();
  }

  function given(i: number): boolean {
    return game.puzzle[i] !== 0;
  }

  async function changed() {
    checked = false;
    if (filled && wrong.size === 0) {
      bank();
      const { next, newBest } = recordSudoku(arcadeRecord(), $state.snapshot(game) as SudokuSave, game.ms);
      result = { ms: game.ms, newBest };
      selected = null;
      await saveArcade(next, true);
      // The daily Sudoku is the same for everyone, so only the normal levels have boards.
      if (!game.help && !game.day) void report(`sudoku.${game.level}`, Math.round(game.ms), { level: game.level, ms: Math.round(game.ms) });
      return;
    }
    if (filled) checked = true;
    await persist();
  }

  function put(d: number) {
    if (selected === null || done || given(selected)) return;
    const i = selected;
    if (notesMode && d) {
      if (game.values[i]) return;
      remember();
      game.notes[i] = game.notes[i]! ^ (1 << d);
      void persist();
      return;
    }
    if (game.values[i] === d) return;
    remember();
    game.values[i] = d;
    if (d) game.notes = clearNotes(game.notes, i, d);
    void changed();
  }

  function undo() {
    const last = history.pop();
    if (!last || done) return;
    game.values = last.values;
    game.notes = last.notes;
    void changed();
  }

  function hint() {
    if (done) return;
    // The selected square if it is empty or wrong, otherwise the first one that needs a number.
    let i = selected !== null && !given(selected) && game.values[selected] !== game.solution[selected] ? selected : -1;
    if (i < 0) i = game.values.findIndex((v, k) => v !== game.solution[k]);
    if (i < 0) return;
    remember();
    selected = i;
    game.values[i] = game.solution[i]!;
    game.notes = clearNotes(game.notes, i, game.values[i]!);
    void changed();
  }

  function pickLevel(level: SudokuLevel) {
    if (started && !done && pendingLevel !== level) {
      pendingLevel = level;
      return;
    }
    newGame(level);
  }

  function newGame(level = game.level) {
    pendingLevel = null;
    game = fresh(level, false);
    helpOffNext = false;
    history = [];
    selected = null;
    result = null;
    checked = false;
    resumedAt = Date.now();
    void persist();
  }

  function setHelp(on: boolean) {
    if (on) {
      game.help = true;
      void persist();
    } else if (!started) {
      game.help = false;
      void persist();
    } else {
      helpOffNext = true;
    }
  }
  let helpOffNext = $state(false);

  function onKey(e: KeyboardEvent) {
    if (typingIn(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key)) put(Number(e.key));
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') put(0);
    else if (e.key === 'n' || e.key === 'N') notesMode = !notesMode;
    else if (e.key.startsWith('Arrow')) {
      const i = selected ?? 40;
      const r = Math.floor(i / 9);
      const c = i % 9;
      if (e.key === 'ArrowUp') selected = ((r + 8) % 9) * 9 + c;
      if (e.key === 'ArrowDown') selected = ((r + 1) % 9) * 9 + c;
      if (e.key === 'ArrowLeft') selected = r * 9 + ((c + 8) % 9);
      if (e.key === 'ArrowRight') selected = r * 9 + ((c + 1) % 9);
    } else return;
    e.preventDefault();
  }

  const shown = $derived(isDaily && solvedToday && !saved() && !result ? game.solution : game.values);
  const selDigit = $derived(selected !== null ? shown[selected] : 0);
  const peers = $derived(selected !== null ? new Set(PEERS[selected]) : new Set<number>());

  function label(i: number): string {
    const v = shown[i];
    const notes = game.notes[i] ? Array.from({ length: 9 }, (_, k) => k + 1).filter((d) => game.notes[i]! & (1 << d)).join(' ') : '';
    const what = v ? String(v) + (given(i) ? ' ' + t('sudoku.given') : '') : notes ? t('sudoku.notesLabel', { notes }) : t('sudoku.empty');
    return t('sudoku.cellLabel', { row: Math.floor(i / 9) + 1, col: (i % 9) + 1, what });
  }
</script>

<section class="cf-arcade cf-sudoku" data-testid="sudoku">
  <ArcadeHead title={isDaily ? t('sudoku.dailyTitle') : t('sudoku.title')} />

  {#if !isDaily}
    <div class="cf-arcade-levels" role="group" aria-label={t('arcade.level')}>
      {#each SUDOKU_LEVELS as level (level)}
        <button type="button" class="cf-chip" class:confirm={pendingLevel === level} aria-pressed={game.level === level} onclick={() => pickLevel(level)}>
          {pendingLevel === level ? t('sudoku.confirmLevel', { level: t('sudoku.level.' + level) }) : t('sudoku.level.' + level)}
        </button>
      {/each}
    </div>
  {:else}
    <p class="muted">{t('sudoku.dailyText')} <a href="#/games/sudoku">{t('sudoku.byLevel')}</a></p>
  {/if}

  <div class="cf-arcade-stats">
    {#if isDaily}<span class="cf-arcade-stat">{t('sudoku.level.' + game.level)}</span>{/if}
    <span class="cf-arcade-stat cf-arcade-time" data-testid="sudoku-time">{formatTime(result ? result.ms : isDaily && solvedToday && !saved() ? solvedToday.ms : elapsed)}</span>
    {#if best !== undefined}<span class="cf-arcade-best">{t('arcade.best', { time: formatTime(best) })}</span>{/if}
  </div>

  <div class="cf-sudoku-layout">
    <div class="cf-sudoku-grid" role="group" aria-label={t('sudoku.boardLabel')} data-state={done ? 'solved' : 'playing'}>
      {#each BOXES as box, b (b)}
      <div class="cf-sudoku-box" role="presentation">
      {#each box as i (i)}
        {@const v = shown[i]}
        <button
          type="button"
          class="cf-sudoku-cell"
          class:given={given(i)}
          class:sel={selected === i}
          class:peer={peers.has(i)}
          class:same={!!v && v === selDigit}
          class:wrong={showWrong && !given(i) && wrong.has(i)}
          data-i={i}
          aria-label={label(i)}
          aria-pressed={selected === i}
          onclick={() => (selected = i)}
        >
          {#if v}
            {v}
          {:else if game.notes[i]}
            <span class="cf-sudoku-notes" aria-hidden="true">
              {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as d (d)}<span>{game.notes[i]! & (1 << d) ? d : ''}</span>{/each}
            </span>
          {/if}
        </button>
      {/each}
      </div>
      {/each}
    </div>

    <div class="cf-sudoku-side">
      {#if result}
        <div class="cf-arcade-result" role="status" data-testid="sudoku-result" data-won="true">
          <p class="cf-arcade-result-title">{t('sudoku.solved', { time: formatTime(result.ms) })}</p>
          {#if result.newBest}<p class="cf-arcade-newbest">{t('arcade.newBest')}</p>{:else if game.help}<p class="muted small">{t('arcade.helpNoRecord')}</p>{/if}
          <div class="cf-arcade-result-actions">
            {#if isDaily}
              <a class="btn primary" href="#/games/sudoku">{t('sudoku.byLevel')}</a>
              <ShareResult text={lineShare(t('sudoku.dailyTitle'), today, formatTime(result.ms), app.settings.uiLanguage, true)} />
            {:else}
              <button type="button" class="btn primary" onclick={() => newGame()}>{t('arcade.newGame')}</button>
            {/if}
          </div>
        </div>
      {:else if isDaily && solvedToday && !saved()}
        <div class="cf-arcade-result" role="status" data-testid="sudoku-result" data-won="true">
          <p class="cf-arcade-result-title">{t('sudoku.dailyDone', { time: formatTime(solvedToday.ms) })}</p>
          <p class="muted small">{t('sudoku.dailyTomorrow')}</p>
          <div class="cf-arcade-result-actions"><a class="btn primary" href="#/games/sudoku">{t('sudoku.byLevel')}</a></div>
          <ShareResult text={lineShare(t('sudoku.dailyTitle'), today, formatTime(solvedToday.ms), app.settings.uiLanguage, true)} />
        </div>
      {:else}
        {#if checked && wrong.size > 0}
          <p class="cf-sudoku-check" role="status" data-testid="sudoku-check">{t('sudoku.wrong', { n: wrong.size })}</p>
        {/if}
        <div class="cf-sudoku-pad" role="group" aria-label={t('sudoku.padLabel')}>
          {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as d (d)}
            <button type="button" class="cf-sudoku-key" onclick={() => put(d)} disabled={!notesMode && remaining[d]! <= 0} aria-label={t('sudoku.put', { n: d })}>
              <span class="cf-sudoku-key-n">{d}</span>
              <span class="cf-sudoku-key-left" aria-hidden="true">{remaining[d]}</span>
            </button>
          {/each}
        </div>
        <div class="cf-sudoku-tools">
          <button type="button" class="btn" onclick={undo}>{t('sudoku.undo')}</button>
          <button type="button" class="btn" onclick={() => put(0)}>{t('sudoku.erase')}</button>
          <button type="button" class="btn" aria-pressed={notesMode} onclick={() => (notesMode = !notesMode)}>{notesMode ? t('sudoku.notesOn') : t('sudoku.notesOff')}</button>
          {#if game.help}<button type="button" class="btn" onclick={hint}>{t('sudoku.hint')}</button>{/if}
        </div>
        <label class="cf-check cf-help-switch">
          <input type="checkbox" role="switch" checked={game.help && !helpOffNext} onchange={(e) => setHelp(e.currentTarget.checked)} />
          <span>{t('arcade.help')}</span>
        </label>
        <p class="muted small">{helpOffNext ? t('arcade.helpOffNext') : game.help ? t('sudoku.helpOn') : t('sudoku.helpOff')}</p>
        {#if !isDaily}<button type="button" class="btn cf-sudoku-new" onclick={() => pickLevel(game.level)}>{pendingLevel === game.level ? t('sudoku.confirmNew') : t('arcade.newGame')}</button>{/if}
      {/if}
    </div>
  </div>
  {#if !isDaily}<LbPanel board={'sudoku.' + game.level} />{/if}
</section>
