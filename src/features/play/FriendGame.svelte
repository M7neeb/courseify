<script lang="ts">
  // Pass and play: two people on one device. Without an id this is the setup; with one, the game.
  // Results are stored from White's side ("won" means White won). These games are never rated.
  import { stillHere } from '../../core/state.svelte.ts';
  import { onDestroy, untrack } from 'svelte';
  import { Chess, type Move } from 'chess.js';
  import ChessBoard from '../../ui/chess/ChessBoard.svelte';
  import SanText from '../../ui/chess/SanText.svelte';
  import BoardSettings from '../../ui/chess/BoardSettings.svelte';
  import { legalTargets, START_FEN } from '../../core/chess.ts';
  import { TIME_CONTROLS, canMate, formatClock, timeLabel, type TimeControl } from '../../core/clock.ts';
  import { FRIEND } from '../../core/achievements.ts';
  import type { SavedGame } from '../../core/types.ts';
  import { chess, gameById, newGameId, saveGame, unfinishedFriendGame } from './chessStore.svelte.ts';
  import { playGameEnd, playGameStart } from '../../ui/chess/chessSounds.ts';
  import { chessPrefs } from '../../ui/chess/prefs.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id?: string } = $props();

  // ---------- setup ----------
  const waiting = $derived(id ? undefined : unfinishedFriendGame());
  let whiteName = $state('');
  let blackName = $state('');
  let time = $state<TimeControl | null>(null);
  let autoFlip = $state(true);

  async function start(players: { w: string; b: string }, tc: TimeControl | null, flip: boolean) {
    const g: SavedGame = {
      id: newGameId(),
      botId: FRIEND,
      color: 'w',
      startFen: START_FEN,
      moves: [],
      startedAt: new Date().toISOString(),
      players,
      autoFlip: flip,
      ...(tc ? { time: { base: tc.base, inc: tc.inc }, clock: { w: tc.base * 1000, b: tc.base * 1000 } } : {})
    };
    const here = stillHere();
    await saveGame(g);
    if (!here()) return;
    playGameStart();
    location.hash = '#/play/friend/' + encodeURIComponent(g.id);
  }

  function begin() {
    void start({ w: whiteName.trim() || t('chess.white'), b: blackName.trim() || t('chess.black') }, time, autoFlip);
  }

  // ---------- the game ----------
  let record = $state<SavedGame | null>(untrack(() => (id ? (gameById(id) ?? null) : null)));
  const game = new Chess(untrack(() => record?.startFen ?? START_FEN));
  type Played = { from: string; to: string; promotion?: string; san: string; color: 'w' | 'b'; after: string };
  const played = (m: Move): Played => ({ from: m.from, to: m.to, promotion: m.promotion, san: m.san, color: m.color, after: game.fen() });
  const replayed: Played[] = [];
  for (const uci of untrack(() => record?.moves ?? [])) replayed.push(played(game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })));
  let history = $state<Played[]>(replayed);
  let fen = $state(game.fen());
  let flipped = $state(false);
  let menuOpen = $state(false);
  let confirmResign = $state(false);
  let overClosed = $state(false);
  let viewPly = $state<number | null>(null);

  const tc = untrack(() => record?.time ?? null);
  let clock = $state(untrack(() => record?.clock ?? (tc ? { w: tc.base * 1000, b: tc.base * 1000 } : { w: 0, b: 0 })));
  const names = $derived(record?.players ?? { w: t('chess.white'), b: t('chess.black') });
  const finished = $derived(!!record?.result);
  const turn = $derived<'w' | 'b'>(fen.split(' ')[1] === 'b' ? 'b' : 'w');
  const viewing = $derived(viewPly !== null && viewPly < history.length);
  const shownFen = $derived(viewing ? (viewPly === 0 ? (record?.startFen ?? START_FEN) : history[viewPly! - 1]!.after) : fen);
  const shownMove = $derived(viewing ? (viewPly! > 0 ? history[viewPly! - 1] : undefined) : history.at(-1));
  const activePly = $derived(viewing ? viewPly! : history.length);
  const targets = $derived(finished || viewing ? new Map<string, string[]>() : legalTargets(new Chess(fen)));
  const base = $derived<'w' | 'b'>(record?.autoFlip && !finished ? turn : 'w');
  const orientation = $derived<'w' | 'b'>(flipped ? (base === 'w' ? 'b' : 'w') : base);
  const top = $derived<'w' | 'b'>(orientation === 'w' ? 'b' : 'w');
  const ticking = $derived(!!tc && !finished && history.length > 0);
  const winner = $derived(record?.result === 'won' ? 'w' : record?.result === 'lost' ? 'b' : null);

  const rows = $derived.by(() => {
    type Cell = { san: string; ply: number };
    const out: { n: number; w?: Cell; b?: Cell }[] = [];
    history.forEach((m, i) => {
      const n = Math.floor(i / 2) + 1;
      if (m.color === 'w') out.push({ n, w: { san: m.san, ply: i + 1 } });
      else if (out.at(-1)?.n === n && !out.at(-1)!.b) out.at(-1)!.b = { san: m.san, ply: i + 1 };
      else out.push({ n, b: { san: m.san, ply: i + 1 } });
    });
    return out;
  });

  let last = performance.now();
  const timer = setInterval(() => {
    const now = performance.now();
    const spent = now - last;
    last = now;
    if (!ticking || !record) return;
    const left = Math.max(0, clock[turn] - spent);
    clock = { ...clock, [turn]: left };
    if (left === 0) {
      const other = turn === 'w' ? 'b' : 'w';
      void finish(canMate(fen, other) ? (other === 'w' ? 'won' : 'lost') : 'draw', canMate(fen, other) ? 'timeout' : 'timeoutMaterial');
    }
  }, 100);
  onDestroy(() => clearInterval(timer));

  async function persist(patch: Partial<SavedGame> = {}) {
    if (!record) return;
    record = { ...record, ...patch, moves: history.map((m) => m.from + m.to + (m.promotion ?? '')), ...(tc ? { clock: { ...clock } } : {}) };
    await saveGame(record);
  }

  async function finish(result: NonNullable<SavedGame['result']>, reason: string) {
    if (!record || record.result) return;
    await persist({ result, reason, finishedAt: new Date().toISOString() });
    playGameEnd();
  }

  function judge() {
    if (game.isCheckmate()) void finish(game.turn() === 'w' ? 'lost' : 'won', 'mate');
    else if (game.isStalemate()) void finish('draw', 'stalemate');
    else if (game.isInsufficientMaterial()) void finish('draw', 'material');
    else if (game.isThreefoldRepetition()) void finish('draw', 'repetition');
    else if (game.isDraw()) void finish('draw', 'fifty');
  }

  function onmove(from: string, to: string, promotion?: string) {
    if (finished || viewing) return;
    const legal = game.moves({ verbose: true }).filter((x) => x.from === from && x.to === to);
    if (legal.length === 0) return;
    const m: Move = game.move({ from, to, ...(legal.some((x) => x.promotion) ? { promotion: promotion ?? 'q' } : {}) });
    if (tc && history.length > 0) clock = { ...clock, [m.color]: clock[m.color] + tc.inc * 1000 };
    history = [...history, played(m)];
    fen = game.fen();
    confirmResign = false;
    void persist();
    judge();
  }

  function takeBack() {
    if (finished || history.length === 0) return;
    game.undo();
    history = history.slice(0, -1);
    fen = game.fen();
    void persist();
  }

  function resign() {
    if (!confirmResign) {
      confirmResign = true;
      return;
    }
    confirmResign = false;
    menuOpen = false;
    // The player to move gives up.
    void finish(turn === 'w' ? 'lost' : 'won', 'resign');
  }

  function rematch() {
    if (!record) return;
    void start({ w: names.b, b: names.w }, tc, record.autoFlip ?? true);
  }

  function view(ply: number) {
    const c = Math.max(0, Math.min(history.length, ply));
    viewPly = c >= history.length ? null : c;
  }

  function followMove(node: HTMLElement, on: boolean) {
    const go = (yes: boolean) => {
      const strip = node.closest('.cf-move-strip') as HTMLElement | null;
      if (yes && strip) strip.scrollTo({ left: node.offsetLeft - strip.clientWidth / 2 + node.offsetWidth / 2, behavior: 'smooth' });
    };
    go(on);
    return { update: go };
  }

  const reasonText = $derived.by(() => {
    if (!record?.result) return '';
    const loser = winner === 'w' ? names.b : names.w;
    return t('friend.reason.' + (record.reason ?? 'mate'), { name: loser });
  });
</script>

{#snippet bar(color: 'w' | 'b')}
  <div class="cf-player-bar">
    <span class="cf-you-avatar cf-friend-avatar" data-color={color} aria-hidden="true">{names[color].slice(0, 1).toUpperCase()}</span>
    <div class="cf-player-text">
      <span class="cf-player-name">{names[color]}</span>
      {#if !finished && turn === color}<span class="muted small">{t('friend.toMove')}</span>{/if}
    </div>
    {#if tc}
      <span class="cf-clock" class:active={ticking && turn === color} class:low={clock[color] < 20_000} role="timer" aria-label={t('friend.clockLabel', { name: names[color] })}>{formatClock(clock[color])}</span>
    {/if}
  </div>
{/snippet}

{#if !id}
  <div class="cf-friend-setup">
    <h2 class="cf-section-title">{t('friend.title')}</h2>
    <p class="muted">{t('friend.text')}</p>
    {#if waiting}
      <a class="btn primary" href={'#/play/friend/' + encodeURIComponent(waiting.id)}>{t('friend.continue', { w: waiting.players?.w ?? '', b: waiting.players?.b ?? '' })}</a>
    {/if}
    <div class="cf-friend-names">
      <label><span><span class="cf-friend-avatar cf-you-avatar" data-color="w" aria-hidden="true"></span>{t('friend.whiteName')}</span>
        <input type="text" bind:value={whiteName} placeholder={t('chess.white')} maxlength="24" autocomplete="off" />
      </label>
      <label><span><span class="cf-friend-avatar cf-you-avatar" data-color="b" aria-hidden="true"></span>{t('friend.blackName')}</span>
        <input type="text" bind:value={blackName} placeholder={t('chess.black')} maxlength="24" autocomplete="off" />
      </label>
    </div>
    <fieldset class="cf-friend-time">
      <legend>{t('bots.time')}</legend>
      <div class="cf-chips">
        {#each TIME_CONTROLS as tcOpt, i (i)}
          <button type="button" class="cf-chip" aria-pressed={tcOpt === time} onclick={() => (time = tcOpt)}>{tcOpt ? timeLabel(tcOpt) : t('bots.noTimer')}</button>
        {/each}
      </div>
    </fieldset>
    <label class="cf-check cf-help-switch">
      <input type="checkbox" role="switch" bind:checked={autoFlip} />
      <span>{t('friend.autoFlip')}</span>
    </label>
    <p class="muted small">{t('friend.unrated')}</p>
    <button type="button" class="btn primary cf-friend-start" onclick={begin}>{t('friend.start')}</button>
  </div>
{:else if !record}
  <p>{t('bots.notFound')}</p>
  <p><a class="btn" href="#/play/friend">{t('friend.title')}</a></p>
{:else}
  <div class="cf-game cf-friend-game" data-turn={turn}>
    <div class="cf-game-board">
      <ol class="cf-move-strip" aria-label={t('bots.moves')}>
        {#each rows as row, i (i)}
          <li>
            <span class="n">{row.n}.</span>
            {#if row.w}<button type="button" class:on={activePly === row.w.ply} use:followMove={activePly === row.w.ply} onclick={() => view(row.w!.ply)}><SanText san={row.w.san} color="w" /></button>{/if}
            {#if row.b}<button type="button" class:on={activePly === row.b.ply} use:followMove={activePly === row.b.ply} onclick={() => view(row.b!.ply)}><SanText san={row.b.san} color="b" /></button>{/if}
          </li>
        {:else}
          <li class="muted">{t('chess.noMovesYet')}</li>
        {/each}
      </ol>
      {@render bar(top)}
      <div class="cf-board-stage">
        <ChessBoard
          fen={shownFen}
          {orientation}
          movable={finished || viewing ? null : turn}
          {targets}
          lastMove={shownMove ? [shownMove.from, shownMove.to] : null}
          sound={chessPrefs.sounds}
          label={t('friend.boardLabel', { w: names.w, b: names.b })}
          annotate
          {onmove}
        />
        {#if record.result && !overClosed}
          <div class="cf-over-pop" class:won={record.result !== 'draw'} role="dialog" aria-labelledby="cf-over-title">
            <button type="button" class="cf-over-close" aria-label={t('common.dismiss')} onclick={() => (overClosed = true)}>×</button>
            <p class="cf-over-title" id="cf-over-title">{winner ? t('friend.won', { name: names[winner] }) : t('friend.draw')}</p>
            <p class="cf-over-reason">{reasonText}</p>
            <div class="cf-over-actions">
              <a class="btn primary" href={'#/play/review/' + encodeURIComponent(record.id)}>{t('bots.review')}</a>
              <button type="button" class="btn" onclick={rematch}>{t('friend.rematch')}</button>
              <a class="btn" href="#/play/friend">{t('friend.newGame')}</a>
            </div>
          </div>
        {/if}
      </div>
      {@render bar(top === 'w' ? 'b' : 'w')}
      {#if viewing}
        <div class="cf-viewing" role="status">
          <button type="button" class="btn small primary" onclick={() => view(history.length)}>{t('bots.backToGame')}</button>
        </div>
      {/if}
    </div>

    <div class="cf-game-side cf-wide-only">
      <div class="cf-game-meta">
        <span>{tc ? timeLabel(tc) : t('bots.noTimer')}</span>
        <span>{t('friend.title')}</span>
      </div>
      {#if record.result}
        <div class="cf-game-over" role="status">
          <p class="cf-game-over-title">{winner ? t('friend.won', { name: names[winner] }) : t('friend.draw')}</p>
          <p>{reasonText}</p>
          <div class="cf-chess-controls">
            <a class="btn primary" href={'#/play/review/' + encodeURIComponent(record.id)}>{t('bots.review')}</a>
            <button type="button" class="btn" onclick={rematch}>{t('friend.rematch')}</button>
            <a class="btn" href="#/play/friend">{t('friend.newGame')}</a>
          </div>
        </div>
      {:else}
        <p class="cf-bot-says">{t('friend.turn', { name: names[turn] })}</p>
      {/if}
      <ol class="cf-score-sheet" aria-label={t('bots.moves')}>
        {#each rows as row, i (i)}
          <li>
            <span class="n">{row.n}.</span>
            {#if row.w}<button type="button" class="cf-sheet-move" class:on={activePly === row.w.ply} onclick={() => view(row.w!.ply)}><SanText san={row.w.san} color="w" /></button>{:else}<span>…</span>{/if}
            {#if row.b}<button type="button" class="cf-sheet-move" class:on={activePly === row.b.ply} onclick={() => view(row.b!.ply)}><SanText san={row.b.san} color="b" /></button>{:else}<span></span>{/if}
          </li>
        {:else}
          <li class="muted">{t('chess.noMovesYet')}</li>
        {/each}
      </ol>
      {#if !record.result}
        <div class="cf-chess-controls">
          <button type="button" class="btn" onclick={takeBack} disabled={history.length === 0}>{t('chess.takeBack')}</button>
          <button type="button" class="btn" onclick={() => void finish('draw', 'agreement')} disabled={history.length < 2}>{t('friend.agreeDraw')}</button>
          <button type="button" class="btn" class:danger={confirmResign} onclick={resign}>{confirmResign ? t('friend.resignConfirm', { name: names[turn] }) : t('friend.resign', { name: names[turn] })}</button>
        </div>
      {/if}
      <div class="cf-chess-controls cf-board-tools">
        <button type="button" class="btn" onclick={() => view(activePly - 1)} disabled={activePly === 0} aria-label={t('chess.back')}>‹</button>
        <button type="button" class="btn" onclick={() => view(activePly + 1)} disabled={!viewing} aria-label={t('chess.next')}>›</button>
        <button type="button" class="btn" onclick={() => (flipped = !flipped)}>{t('chess.flip')}</button>
      </div>
    </div>
  </div>

  <div class="cf-action-bar" role="toolbar" aria-label={t('bots.actions')}>
    <button type="button" class="cf-action" aria-haspopup="dialog" aria-expanded={menuOpen} onclick={() => (menuOpen = true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      <span>{t('bots.menu')}</span>
    </button>
    {#if !record.result}
      <button type="button" class="cf-action" onclick={takeBack} disabled={history.length === 0}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
        <span>{t('chess.takeBack')}</span>
      </button>
    {:else}
      <a class="cf-action" href={'#/play/review/' + encodeURIComponent(record.id)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h16M8 15l4-4 3 3 5-6" /></svg>
        <span>{t('bots.review')}</span>
      </a>
    {/if}
    <button type="button" class="cf-action" onclick={() => view(activePly - 1)} disabled={activePly === 0} aria-label={t('chess.back')}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
    <button type="button" class="cf-action" onclick={() => view(activePly + 1)} disabled={!viewing} aria-label={t('chess.next')}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </button>
  </div>

  {#if menuOpen}
    <div class="cf-pullup-backdrop" role="presentation" onclick={() => (menuOpen = false)}></div>
    <div class="cf-pullup" role="dialog" aria-modal="true" aria-label={t('bots.menu')}>
      <div class="cf-pullup-head">
        <p>{t('bots.menu')}</p>
        <button type="button" class="cf-icon-btn" aria-label={t('common.dismiss')} onclick={() => (menuOpen = false)}>×</button>
      </div>
      <div class="cf-pullup-actions">
        {#if !record.result}
          <button type="button" class="btn" onclick={() => { menuOpen = false; void finish('draw', 'agreement'); }} disabled={history.length < 2}>{t('friend.agreeDraw')}</button>
          <button type="button" class="btn" class:danger={confirmResign} onclick={resign}>{confirmResign ? t('friend.resignConfirm', { name: names[turn] }) : t('friend.resign', { name: names[turn] })}</button>
        {:else}
          <button type="button" class="btn" onclick={() => { menuOpen = false; rematch(); }}>{t('friend.rematch')}</button>
        {/if}
        <button type="button" class="btn" onclick={() => { flipped = !flipped; menuOpen = false; }}>{t('chess.flip')}</button>
        <a class="btn" href="#/play/friend">{t('friend.newGame')}</a>
      </div>
      <BoardSettings />
    </div>
  {/if}
{/if}
