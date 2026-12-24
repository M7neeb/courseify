<script lang="ts">
  // A game against a bot. Every move is saved, so a game can be left and continued later (the
  // clocks stop while you are away). With a clock you can premove while the bot thinks.
  import { typingIn } from '../../ui/keys.ts';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { Chess, type Move, type Square } from 'chess.js';
  import ChessBoard from '../../ui/chess/ChessBoard.svelte';
  import Piece from '../../ui/chess/Piece.svelte';
  import BotAvatar from '../../ui/chess/BotAvatar.svelte';
  import YouAvatar from '../../ui/chess/YouAvatar.svelte';
  import SanText from '../../ui/chess/SanText.svelte';
  import BoardSettings from '../../ui/chess/BoardSettings.svelte';
  import Celebrate from '../../ui/Celebrate.svelte';
  import { playCelebrate } from '../../ui/sound.ts';
  import { playBoardSound, playGameEnd, playGameStart, playLowTime } from '../../ui/chess/chessSounds.ts';
  import { chessPrefs } from '../../ui/chess/prefs.svelte.ts';
  import { legalTargets, type BoardArrow } from '../../core/chess.ts';
  import { botById } from '../../core/bots.ts';
  import { botThinkTime, canMate, capturedPieces, formatClock, timeLabel } from '../../core/clock.ts';
  import { poolFor, poolRating, ratingText } from '../../core/rating.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { app, navigate, stillHere } from '../../core/state.svelte.ts';
  import type { SavedGame } from '../../core/types.ts';
  import { bestMoveFor, botAcceptsDraw, botMove, chess, deleteGame, gameById, newGameId, saveFinishedGame, saveGame } from './chessStore.svelte.ts';
  import { prefersLessMotion } from '../../ui/motion.ts';
  import { newGame as engineNewGame } from '../../ui/chess/stockfish.ts';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id: string } = $props();


  const saved = untrack(() => gameById(id));
  const bot = saved ? botById(saved.botId) : undefined;

  let record = $state<SavedGame | undefined>(saved ? { ...saved } : undefined);
  let game = new Chess(saved?.startFen);
  for (const m of saved?.moves ?? []) {
    try {
      game.move({ from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square, promotion: m[4] });
    } catch {
      break;
    }
  }
  let fen = $state(game.fen());
  let history = $state<Move[]>(game.history({ verbose: true }));
  let thinking = $state(false);
  let hintArrow = $state<BoardArrow | null>(null);
  let hinting = $state(false);
  let confirmResign = $state(false);
  let flipped = $state(false);
  let premove = $state<{ from: string; to: string; promotion?: string } | null>(null);
  let chat = $state('');
  let drawState = $state<'idle' | 'asking' | 'declined'>('idle');
  let lastOfferPly = $state(-99);
  /** The phone game menu (draw, resign, flip, settings). */
  let menuOpen = $state(false);
  let generation = 0;
  let destroyed = false;

  const learner = saved?.color ?? 'w';
  const botColor = learner === 'w' ? 'b' : 'w';
  const finished = $derived(Boolean(record?.result));
  const turnColor = $derived<'w' | 'b'>(fen.split(' ')[1] === 'b' ? 'b' : 'w');
  const myTurn = $derived(!finished && !thinking && turnColor === learner);
  const targets = $derived(myTurn ? legalTargets(new Chess(fen)) : new Map<string, string[]>());
  const canPremove = $derived(!finished && !myTurn && chessPrefs.premoves && turnColor === botColor);
  const preTargets = $derived(canPremove ? premoveTargets(fen) : new Map<string, string[]>());
  const lastMove = $derived<[string, string] | null>(history.length > 0 ? [history.at(-1)!.from, history.at(-1)!.to] : null);
  const marks = $derived.by(() => {
    const out: Record<string, 'premove'> = {};
    if (premove) {
      out[premove.from] = 'premove';
      out[premove.to] = 'premove';
    }
    return out;
  });
  const lost = $derived(capturedPieces(fen));
  const myAdvantage = $derived(learner === 'w' ? lost.diff : -lost.diff);
  /** Moves as "1. e4 e5" pairs for the score sheet. */
  const rows = $derived.by(() => {
    type Cell = { san: string; ply: number };
    const out: { n: number; w?: Cell; b?: Cell }[] = [];
    const startBlack = (record?.startFen.split(' ')[1] ?? 'w') === 'b';
    history.forEach((m, i) => {
      const ply = i + (startBlack ? 1 : 0);
      const n = Math.floor(ply / 2) + 1;
      const cell = { san: m.san, ply: i + 1 };
      if (m.color === 'w') out.push({ n, w: cell });
      else if (out.length > 0 && out.at(-1)!.n === n && !out.at(-1)!.b) out.at(-1)!.b = cell;
      else out.push({ n, b: cell });
    });
    return out;
  });

  // ---------- looking back during the game ----------
  /** The position being looked at (number of moves played), or null for the live board. */
  let viewPly = $state<number | null>(null);
  let overClosed = $state(false);
  const viewing = $derived(viewPly !== null && viewPly < history.length);
  const shownFen = $derived(viewing ? (viewPly === 0 ? (record?.startFen ?? fen) : history[viewPly! - 1]!.after) : fen);
  const shownLast = $derived.by<[string, string] | null>(() => {
    if (!viewing) return lastMove;
    const m = viewPly! > 0 ? history[viewPly! - 1] : undefined;
    return m ? [m.from, m.to] : null;
  });
  const activePly = $derived(viewing ? viewPly! : history.length);
  /** "12. Nf6" or "12… Nf6" for the move being looked at, or the start. */
  const viewedLabel = $derived.by(() => {
    for (const row of rows) {
      if (row.w?.ply === viewPly) return `${row.n}. ${row.w.san}`;
      if (row.b?.ply === viewPly) return `${row.n}… ${row.b.san}`;
    }
    return t('bots.startPosition');
  });

  function view(ply: number) {
    const clamped = Math.max(0, Math.min(history.length, ply));
    viewPly = clamped >= history.length ? null : clamped;
  }

  // A new move brings the board back to the game.
  $effect(() => {
    void history.length;
    untrack(() => (viewPly = null));
  });

  /** Keeps the newest (or the looked-at) move in sight in the move list. */
  function followMove(node: HTMLElement, on: boolean) {
    const go = (yes: boolean) => {
      if (!yes) return;
      const strip = node.closest('.cf-move-strip') as HTMLElement | null;
      if (strip) {
        strip.scrollTo({ left: node.offsetLeft - strip.clientWidth / 2 + node.offsetWidth / 2, behavior: 'smooth' });
        return;
      }
      const list = node.closest('.cf-score-sheet') as HTMLElement | null;
      if (!list) return;
      const top = node.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top + node.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTo({ top: top - list.clientHeight / 2, behavior: 'smooth' });
    };
    go(on);
    return { update: go };
  }
  const profileName = $derived(app.settings.profileName?.trim() || t('bots.you'));
  const orientation = $derived<'w' | 'b'>(flipped ? botColor : learner);
  const myMoves = $derived(history.filter((m) => m.color === learner).length);

  // ---------- clocks ----------
  const tc = saved?.time ?? null;
  let clock = $state({ w: saved?.clock?.w ?? (tc ? tc.base * 1000 : 0), b: saved?.clock?.b ?? (tc ? tc.base * 1000 : 0) });
  let turnStart = performance.now();
  let now = $state(performance.now());
  let warnedLow = false;
  /** Clocks start once both sides have made a move, as on lichess. */
  const running = $derived(Boolean(tc) && !finished && history.length >= 2);
  const shown = $derived({
    w: running && turnColor === 'w' ? clock.w - (now - turnStart) : clock.w,
    b: running && turnColor === 'b' ? clock.b - (now - turnStart) : clock.b
  });
  let ticker: ReturnType<typeof setInterval> | undefined;

  onMount(() => {
    if (tc) {
      ticker = setInterval(() => {
        if (!running || !record) return;
        now = performance.now();
        const left = shown[turnColor];
        if (turnColor === learner && !warnedLow && left < 10_000 && tc.base >= 60) {
          warnedLow = true;
          playLowTime();
        }
        if (left <= 0) flag(turnColor);
      }, 100);
    }
    if (record && history.length === 0 && !record.result) playGameStart();
    chat = record && !record.result && history.length < 2 ? hello() : '';
  });

  onDestroy(() => {
    destroyed = true;
    clearInterval(ticker);
    // Leaving stops the clock: what was used on this turn is kept.
    if (tc && running && record && !record.result) {
      const spent = performance.now() - turnStart;
      clock[turnColor] = Math.max(0, clock[turnColor] - spent);
      void saveGame({ ...$state.snapshot(record), clock: { ...clock } } as SavedGame);
    }
  });

  /** Counts a number up (or down) to its new value, the way the rating moves after a game. */
  function countUp(node: HTMLElement, { from, to }: { from: number; to: number }) {
    if (from === to || prefersLessMotion()) return;
    const started = performance.now();
    const ms = 900;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - started) / ms);
      const eased = 1 - (1 - k) ** 3;
      node.textContent = String(Math.round(from + (to - from) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    node.textContent = String(from);
    raf = requestAnimationFrame(tick);
    return { destroy: () => cancelAnimationFrame(raf) };
  }

  function hello(): string {
    if (!bot) return '';
    return bot.custom ? t('bots.hello.custom', { elo: bot.elo }) : t('bots.hello.' + bot.id);
  }

  function say(event: string) {
    if (!bot) return;
    chat = t(`bots.chat.${bot.style}.${event}`, { name: profileName });
  }

  /** Squares the learner could premove to. Like lichess, by how the piece moves, through other
   *  pieces and onto your own (so "if he takes, I take back" works); whether the move is legal is
   *  checked when it is played. */
  function premoveTargets(position: string): Map<string, string[]> {
    const out = new Map<string, string[]>();
    const rows = (position.split(' ')[0] ?? '').split('/');
    const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? 'abcdefgh'[f] + r : null);
    rows.forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) {
          f += Number(ch);
          continue;
        }
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        const kind = ch.toLowerCase();
        const r = 8 - i;
        const file = f;
        f += 1;
        if (color !== learner) continue;
        const to: string[] = [];
        const add = (df: number, dr: number) => {
          const sq = at(file + df, r + dr);
          if (sq) to.push(sq);
        };
        const ray = (df: number, dr: number) => {
          for (let k = 1; k < 8; k += 1) add(df * k, dr * k);
        };
        if (kind === 'p') {
          const dir = color === 'w' ? 1 : -1;
          add(0, dir);
          if (r === (color === 'w' ? 2 : 7)) add(0, 2 * dir);
          add(-1, dir);
          add(1, dir);
        } else if (kind === 'n') {
          for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const) add(df, dr);
        } else if (kind === 'k') {
          for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) if (df || dr) add(df, dr);
          if (file === 4 && r === (color === 'w' ? 1 : 8)) {
            add(2, 0);
            add(-2, 0);
          }
        } else {
          if (kind !== 'b') for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) ray(df, dr);
          if (kind !== 'r') for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) ray(df, dr);
        }
        if (to.length) out.set('abcdefgh'[file] + r, to);
      }
    });
    return out;
  }

  async function persist(patch: Partial<SavedGame> = {}) {
    if (!record) return;
    record = { ...record, ...patch, moves: history.map((m) => m.from + m.to + (m.promotion ?? '')), ...(tc ? { clock: { ...clock } } : {}) };
    await saveGame(record);
  }

  async function finish(result: NonNullable<SavedGame['result']>, reason: string) {
    if (!record || record.result) return;
    generation += 1;
    thinking = false;
    premove = null;
    record = { ...record, result, reason, finishedAt: new Date().toISOString(), moves: history.map((m) => m.from + m.to + (m.promotion ?? '')), ...(tc ? { clock: { ...clock } } : {}) };
    const ending = saveFinishedGame(record);
    playGameEnd();
    say(result === 'won' ? 'botLost' : result === 'lost' ? 'botWon' : 'draw');
    record = await ending;
    if (result === 'won' && app.settings.sounds && app.settings.celebrations) playCelebrate();
  }

  /** Ends the game when the position says so. Returns true when it is over. */
  function judge(): boolean {
    if (!record || record.result) return true;
    if (game.isCheckmate()) void finish(game.turn() === learner ? 'lost' : 'won', 'mate');
    else if (game.isStalemate()) void finish('draw', 'stalemate');
    else if (game.isInsufficientMaterial()) void finish('draw', 'material');
    else if (game.isThreefoldRepetition()) void finish('draw', 'repetition');
    else if (game.isDraw()) void finish('draw', 'fifty');
    else return false;
    return true;
  }

  /** A side ran out of time: it loses, unless the other side could never mate. */
  function flag(color: 'w' | 'b') {
    if (!record || record.result) return;
    clock[color] = 0;
    const other = color === 'w' ? 'b' : 'w';
    const result = canMate(fen, other) ? (color === learner ? 'lost' : 'won') : 'draw';
    void finish(result, result === 'draw' ? 'timeoutMaterial' : 'timeout');
  }

  /** Charges the clock of the side that just moved and adds its increment. */
  function punchClock(color: 'w' | 'b') {
    if (!tc) return;
    // The mover's clock ran during this turn when two moves had been made before it.
    if (history.length >= 3) {
      const left = clock[color] - (performance.now() - turnStart);
      // Out of time before the move landed: the flag fell first.
      if (left <= 0 && !record?.result) {
        flag(color);
        return;
      }
      clock[color] = left + tc.inc * 1000;
    }
    turnStart = performance.now();
    now = turnStart;
    const times = [...(record?.times ?? []), Math.round(clock[color])];
    if (record) record = { ...record, times };
  }

  function applyMove(from: string, to: string, promotion?: string): Move | null {
    try {
      const move = game.move({ from, to, promotion: promotion ?? 'q' });
      fen = game.fen();
      history = game.history({ verbose: true });
      return move;
    } catch {
      return null;
    }
  }

  async function botTurn() {
    if (!record || !bot || record.result) return;
    const mine = generation;
    thinking = true;
    const thinkMs = tc ? botThinkTime(clock[botColor], tc.inc, 1500) : undefined;
    const uci = await botMove(game.fen(), bot.id, { played: history.map((m) => m.from + m.to + (m.promotion ?? '')), startFen: record.startFen, thinkMs });
    if (mine !== generation || destroyed || !record || record.result) return;
    thinking = false;
    if (!uci) return;
    const before = myAdvantage;
    const move = applyMove(uci.slice(0, 2), uci.slice(2, 4), uci[4]);
    if (!move) return;
    punchClock(botColor);
    if (judge()) return;
    // A word from the bot now and then.
    if (game.inCheck()) say('check');
    else if (move.captured && move.captured !== 'p') say('capture');
    else if (myAdvantage <= -3 && before > -3) say('winning');
    else if (myAdvantage >= 3 && before < 3) say('losing');
    void persist();
    // A premove goes straight in when it is still legal.
    if (premove) {
      const p = premove;
      premove = null;
      if (new Chess(fen).moves({ verbose: true }).some((m) => m.from === p.from && m.to === p.to)) learnerMove(p.from, p.to, p.promotion);
    }
  }

  function learnerMove(from: string, to: string, promotion?: string) {
    const move = applyMove(from, to, promotion);
    if (!move) return;
    hintArrow = null;
    confirmResign = false;
    if (drawState === 'declined') drawState = 'idle';
    punchClock(learner);
    if (judge()) return;
    void persist();
    void botTurn();
  }

  function onmove(from: string, to: string, promotion?: string) {
    if (myTurn) learnerMove(from, to, promotion);
    else if (canPremove) {
      premove = { from, to, promotion };
      playBoardSound('premove');
    }
  }

  function takeBack() {
    if (thinking || !record?.assist || finished) return;
    let index = history.length - 1;
    while (index >= 0 && history[index]?.color !== learner) index -= 1;
    if (index < 0) return;
    generation += 1;
    while (game.history().length > index) game.undo();
    fen = game.fen();
    history = game.history({ verbose: true });
    hintArrow = null;
    premove = null;
    drawState = 'idle';
    lastOfferPly = Math.min(lastOfferPly, index - 10);
    turnStart = performance.now();
    void persist({ assisted: true, times: (record.times ?? []).slice(0, index) });
  }

  async function hint() {
    if (!myTurn || hinting || !record?.assist) return;
    hinting = true;
    const mine = generation;
    const asked = game.fen();
    const uci = await bestMoveFor(asked);
    hinting = false;
    // You moved while the hint was on its way: it no longer fits the board.
    if (mine !== generation || !uci || destroyed || game.fen() !== asked) return;
    hintArrow = { from: uci.slice(0, 2), to: uci.slice(2, 4), tone: 'hint' };
    void persist({ assisted: true });
  }

  function resign() {
    if (!confirmResign) {
      confirmResign = true;
      return;
    }
    confirmResign = false;
    void finish('lost', 'resign');
  }

  /** Before your first move a game can be called off; it is not saved. */
  async function abort() {
    if (!record) return;
    generation += 1;
    const gone = record.id;
    record = undefined;
    const here = stillHere();
    await deleteGame(gone);
    if (here()) navigate({ name: 'play' });
  }

  async function offerDraw() {
    if (!record || !bot || finished || drawState === 'asking') return;
    drawState = 'asking';
    lastOfferPly = history.length;
    const plies = history.length;
    chat = t('bots.drawThinking', { name: bot.name });
    const yes = await botAcceptsDraw(fen, bot.id, botColor, history.length);
    if (!record || record.result || destroyed) return;
    // The position moved on while the bot was thinking about it: the offer lapses.
    if (history.length !== plies) {
      drawState = 'idle';
      chat = '';
      return;
    }
    if (yes) {
      chat = t('bots.drawYes');
      void finish('draw', 'agreement');
    } else {
      drawState = 'declined';
      chat = t('bots.drawNo');
    }
  }

  async function rematch() {
    if (!record) return;
    const next = newGameId();
    engineNewGame();
    const color = record.color === 'w' ? 'b' : 'w';
    await saveGame({
      id: next,
      botId: record.botId,
      color,
      startFen: record.startFen,
      moves: [],
      startedAt: new Date().toISOString(),
      assist: record.assist,
      rated: record.rated,
      ...(record.time ? { time: record.time, clock: { w: record.time.base * 1000, b: record.time.base * 1000 } } : {})
    });
    navigate({ name: 'play', view: 'game', id: next });
  }

  function onKey(event: KeyboardEvent) {
    if (typingIn(event.target)) return;
    if (event.key === 'ArrowLeft') view(activePly - 1);
    else if (event.key === 'ArrowRight') view(activePly + 1);
    else if (event.key === 'ArrowUp' || event.key === 'Home') view(0);
    else if (event.key === 'ArrowDown' || event.key === 'End') view(history.length);
    else if (event.key === 'Escape') {
      if (menuOpen) menuOpen = false;
      else premove = null;
    }
    else return;
    if (event.key !== 'Escape') event.preventDefault();
  }

  // The bot moves first when the learner plays Black, or when a saved game stopped on its turn.
  $effect(() => {
    untrack(() => {
      if (record && !record.result && game.turn() !== learner && !game.isGameOver()) void botTurn();
    });
  });
</script>

<svelte:window onkeydown={onKey} />

{#snippet clockFace(color: 'w' | 'b')}
  {#if tc}
    <span class="cf-clock" class:active={running && turnColor === color} class:low={shown[color] < 20_000} data-color={color} role="timer" aria-label={t('bots.clockLabel', { side: t(color === learner ? 'bots.you' : 'chess.' + (color === 'w' ? 'white' : 'black')) })}>
      {formatClock(shown[color])}
    </span>
  {/if}
{/snippet}

{#snippet takenBy(color: 'w' | 'b')}
  {@const pieces = color === 'w' ? lost.b : lost.w}
  {@const ahead = color === 'w' ? lost.diff : -lost.diff}
  <span class="cf-captured" data-color={color === 'w' ? 'b' : 'w'} aria-label={t('bots.capturedLabel', { n: pieces.length })}>
    {#each pieces as p, i (i)}<span class="cf-cap" class:gap={i > 0 && pieces[i - 1] !== p}><Piece piece={(color === 'w' ? 'b' : 'w') + p} /></span>{/each}
    {#if ahead > 0}<span class="cf-material">+{ahead}</span>{/if}
  </span>
{/snippet}

{#snippet botBar()}
  <div class="cf-player-bar">
    <BotAvatar bot={bot!} size={34} />
    <div class="cf-player-text">
      <span class="cf-player-name">{bot!.name} <span class="muted">({bot!.elo})</span></span>
      {@render takenBy(botColor)}
    </div>
    {#if thinking}<span class="cf-thinking" role="status">{t('bots.thinking')}</span>{/if}
    {@render clockFace(botColor)}
  </div>
{/snippet}

{#snippet myBar()}
  <div class="cf-player-bar">
    <YouAvatar />
    <div class="cf-player-text">
      <span class="cf-player-name">{profileName}{#if record?.rated}<span class="muted">&nbsp;({ratingText(poolRating(chess.record, poolFor(tc)))})</span>{/if}</span>
      {@render takenBy(learner)}
    </div>
    {@render clockFace(learner)}
  </div>
{/snippet}

{#if !record || !bot}
  <p>{t('bots.notFound')}</p>
  <p><a class="btn" href="#/play">{t('bots.choose')}</a></p>
{:else}
  <div class="cf-game">
    <div class="cf-game-board">
      <ol class="cf-move-strip" aria-label={t('bots.moves')}>
        {#each rows as row, i (i)}
          <li>
            <span class="n">{row.n}.</span>
            {#if row.w}<button type="button" class:on={activePly === row.w.ply} use:followMove={activePly === row.w.ply} onclick={() => view(row.w!.ply)}><SanText san={row.w.san} color="w" /></button>{:else}<span class="dots">…</span>{/if}
            {#if row.b}<button type="button" class:on={activePly === row.b.ply} use:followMove={activePly === row.b.ply} onclick={() => view(row.b!.ply)}><SanText san={row.b.san} color="b" /></button>{/if}
          </li>
        {:else}
          <li class="muted">{t('chess.noMovesYet')}</li>
        {/each}
      </ol>
      {#if orientation === learner}{@render botBar()}{:else}{@render myBar()}{/if}
      <div class="cf-board-stage">
      <ChessBoard
        fen={shownFen}
        {orientation}
        movable={!viewing && (myTurn || canPremove) ? learner : null}
        targets={myTurn ? targets : preTargets}
        premove={canPremove}
        lastMove={shownLast}
        marks={viewing ? {} : marks}
        arrows={hintArrow && !viewing ? [hintArrow] : []}
        label={t('bots.boardLabel', { name: bot.name })}
        annotate
        {onmove}
        onemptyclick={() => (premove = null)}
      />
      {#if record.result && !overClosed}
        <div class="cf-over-pop" class:won={record.result === 'won'} class:lost={record.result === 'lost'} role="dialog" aria-labelledby="cf-over-title">
          <button type="button" class="cf-over-close" aria-label={t('common.dismiss')} onclick={() => (overClosed = true)}>×</button>
          <p class="cf-over-title" id="cf-over-title">{t('bots.end.' + record.result)}</p>
          <div class="cf-over-vs" aria-hidden="true">
            <YouAvatar size={56} />
            <span class="cf-over-vs-word">vs</span>
            <BotAvatar {bot} size={56} />
          </div>
          <p class="cf-over-reason">{t('bots.reason.' + (record.reason ?? 'mate') + '.' + record.result, { name: bot.name })}</p>
          {#if record.ratingChange !== undefined}
            {@const after = record.ratingAfter ?? Math.round(poolRating(chess.record, poolFor(tc)).value)}
            <p class="cf-over-rating">
              <span class="cf-over-pool">{t('rating.pool.' + (record.ratingPool ?? poolFor(tc)))}</span>
              <span class="cf-rating-count" use:countUp={{ from: after - record.ratingChange, to: after }}>{after}</span>
              <span class="cf-rating-change cf-pop" class:up={record.ratingChange > 0} class:down={record.ratingChange < 0}>{record.ratingChange > 0 ? '+' : ''}{record.ratingChange}</span>
            </p>
          {/if}
          <div class="cf-over-actions">
            <a class="btn primary" href={'#/play/review/' + encodeURIComponent(record.id)}>{t('bots.review')}</a>
            <button type="button" class="btn" onclick={rematch}>{t('bots.rematch')}</button>
            <a class="btn" href="#/play">{t('bots.newBot')}</a>
          </div>
        </div>
      {/if}
      </div>
      {#if orientation === learner}{@render myBar()}{:else}{@render botBar()}{/if}
      {#if viewing}
        <div class="cf-viewing" role="status">
          <span>{t('bots.viewing', { move: viewedLabel })}</span>
          <button type="button" class="btn small primary" onclick={() => view(history.length)}>{t('bots.backToGame')}</button>
        </div>
      {/if}
    </div>

    <div class="cf-game-side">
      <div class="cf-game-meta">
        <span>{tc ? timeLabel(tc) : t('bots.noTimer')}</span>
        <span>{record.rated ? t('bots.rated') : t('bots.casual')}</span>
      </div>

      {#if chat}
        <div class="cf-chat">
          <BotAvatar {bot} size={28} />
          <p class="cf-chat-bubble" aria-live="polite">{chat}</p>
        </div>
      {/if}

      {#if record.result}
        <div class="cf-game-over" class:won={record.result === 'won'} class:lost={record.result === 'lost'} role="status">
          <p class="cf-game-over-title">{t('bots.end.' + record.result)}</p>
          <p>{t('bots.reason.' + (record.reason ?? 'mate') + '.' + record.result, { name: bot.name })}</p>
          {#if record.ratingChange !== undefined}
            {@const after = record.ratingAfter ?? Math.round(poolRating(chess.record, poolFor(tc)).value)}
            <p class="cf-rating-line">
              {t('rating.after', { pool: t('rating.pool.' + (record.ratingPool ?? poolFor(tc))) })}<span class="cf-rating-count" use:countUp={{ from: after - record.ratingChange, to: after }}>{after}</span>
              <span class="cf-rating-change cf-pop" class:up={record.ratingChange > 0} class:down={record.ratingChange < 0}>{record.ratingChange > 0 ? '+' : ''}{record.ratingChange}</span>
            </p>
          {/if}
          {#if record.result === 'won' && app.settings.celebrations}<Celebrate message={t('chess.wellPlayed')} />{/if}
          <div class="cf-chess-controls">
            <a class="btn primary" href={'#/play/review/' + encodeURIComponent(record.id)}>{t('bots.review')}</a>
            <button type="button" class="btn" onclick={rematch}>{t('bots.rematch')}</button>
            <a class="btn" href="#/play">{t('bots.newBot')}</a>
          </div>
        </div>
      {:else if !chat}
        <p class="cf-bot-says">{myTurn ? t('chess.yourMove') : t('bots.thinking')}</p>
      {/if}

      <ol class="cf-score-sheet cf-wide-only" aria-label={t('bots.moves')}>
        {#each rows as row, i (i)}
          <li>
            <span class="n">{row.n}.</span>
            {#if row.w}<button type="button" class="cf-sheet-move" class:on={activePly === row.w.ply} aria-current={activePly === row.w.ply ? 'step' : undefined} use:followMove={activePly === row.w.ply} onclick={() => view(row.w!.ply)}><SanText san={row.w.san} color="w" /></button>{:else}<span>…</span>{/if}
            {#if row.b}<button type="button" class="cf-sheet-move" class:on={activePly === row.b.ply} aria-current={activePly === row.b.ply ? 'step' : undefined} use:followMove={activePly === row.b.ply} onclick={() => view(row.b!.ply)}><SanText san={row.b.san} color="b" /></button>{:else}<span></span>{/if}
          </li>
        {:else}
          <li class="muted">{t('chess.noMovesYet')}</li>
        {/each}
      </ol>

      {#if !record.result}
        <div class="cf-chess-controls cf-wide-only">
          {#if record.assist}
            <button type="button" class="btn" onclick={hint} disabled={!myTurn || hinting}>{hinting ? t('chess.hintThinking') : t('chess.hint')}</button>
            <button type="button" class="btn" onclick={takeBack} disabled={thinking || !history.some((m) => m.color === learner)}>{t('chess.takeBack')}</button>
          {/if}
          {#if myMoves === 0}
            <button type="button" class="btn" onclick={abort}>{t('bots.abort')}</button>
          {:else}
            <button type="button" class="btn" onclick={offerDraw} disabled={drawState === 'asking' || history.length - lastOfferPly < 10}>{t('bots.offerDraw')}</button>
            <button type="button" class="btn" class:danger={confirmResign} onclick={resign}>{confirmResign ? t('bots.resignConfirm') : t('bots.resign')}</button>
            {#if confirmResign}<button type="button" class="link" onclick={() => (confirmResign = false)}>{t('common.cancel')}</button>{/if}
          {/if}
        </div>
      {/if}
      <div class="cf-chess-controls cf-board-tools cf-wide-only">
        <button type="button" class="btn" onclick={() => view(0)} disabled={history.length === 0 || activePly === 0} aria-label={t('chess.first')}>«</button>
        <button type="button" class="btn" onclick={() => view(activePly - 1)} disabled={activePly === 0} aria-label={t('chess.back')}>‹</button>
        <button type="button" class="btn" onclick={() => view(activePly + 1)} disabled={!viewing} aria-label={t('chess.next')}>›</button>
        <button type="button" class="btn" onclick={() => view(history.length)} disabled={!viewing} aria-label={t('chess.last')}>»</button>
        <button type="button" class="btn" onclick={() => (flipped = !flipped)}>{t('chess.flip')}</button>
        {#if premove}<button type="button" class="link small" onclick={() => (premove = null)}>{t('bots.cancelPremove')}</button>{/if}
      </div>
      <p class="muted small cf-draw-tip cf-wide-only">{t('chess.drawTip')}</p>
    </div>
    <LbPanel board={'chess.' + (record.ratingPool ?? poolFor(tc))} fallback="chess" link={!!record.result} />
  </div>

  <div class="cf-action-bar" role="toolbar" aria-label={t('bots.actions')}>
    <button type="button" class="cf-action" aria-haspopup="dialog" aria-expanded={menuOpen} onclick={() => (menuOpen = true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      <span>{t('bots.menu')}</span>
    </button>
    {#if record.assist && !record.result}
      <button type="button" class="cf-action" onclick={hint} disabled={!myTurn || hinting}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" /></svg>
        <span>{t('bots.hintShort')}</span>
      </button>
      <button type="button" class="cf-action" onclick={takeBack} disabled={thinking || !history.some((m) => m.color === learner)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
        <span>{t('chess.takeBack')}</span>
      </button>
    {:else if record.result}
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
          {#if myMoves === 0}
            <button type="button" class="btn" onclick={() => { menuOpen = false; void abort(); }}>{t('bots.abort')}</button>
          {:else}
            <button type="button" class="btn" onclick={() => { menuOpen = false; void offerDraw(); }} disabled={drawState === 'asking' || history.length - lastOfferPly < 10}>{t('bots.offerDraw')}</button>
            <button type="button" class="btn" class:danger={confirmResign} onclick={() => { resign(); if (!confirmResign) menuOpen = false; }}>{confirmResign ? t('bots.resignConfirm') : t('bots.resign')}</button>
          {/if}
        {:else}
          <button type="button" class="btn" onclick={() => { menuOpen = false; void rematch(); }}>{t('bots.rematch')}</button>
        {/if}
        <button type="button" class="btn" onclick={() => { flipped = !flipped; menuOpen = false; }}>{t('chess.flip')}</button>
        {#if premove}<button type="button" class="btn" onclick={() => { premove = null; menuOpen = false; }}>{t('bots.cancelPremove')}</button>{/if}
        <a class="btn" href="#/play">{t('bots.newBot')}</a>
      </div>
      <BoardSettings />
    </div>
  {/if}
{/if}
