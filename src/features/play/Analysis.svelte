<script lang="ts">
  // The analysis board: move either side's pieces freely, from the start, a pasted position or a
  // saved game, with the engine's view of the position (eval bar and its three best lines).
  // Playing a different move from the middle of the line replaces the rest of the line.
  import { typingIn } from '../../ui/keys.ts';
  import { onDestroy, onMount, untrack } from 'svelte';
  import { Chess } from 'chess.js';
  import ChessBoard from '../../ui/chess/ChessBoard.svelte';
  import SanText from '../../ui/chess/SanText.svelte';
  import { gameAt, legalTargets, START_FEN } from '../../core/chess.ts';
  import { formatEval, sanLine, terminalEval, whiteWinChance } from '../../core/review.ts';
  import type { PositionEval } from '../../core/types.ts';
  import { analyse, watchEngineStatus, type EngineLine, type EngineStatus } from '../../ui/chess/stockfish.ts';
  import { chess, gameById, toPositionEval } from './chessStore.svelte.ts';
  import { chessPrefs } from '../../ui/chess/prefs.svelte.ts';
  import { navigate } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id?: string } = $props();

  const from = untrack(() => (id ? gameById(id) : undefined));
  let startFen = $state(from?.startFen ?? START_FEN);
  let moves = $state<string[]>(from ? [...from.moves] : []);
  let ply = $state(from ? from.moves.length : 0);
  let orientation = $state<'w' | 'b'>(from?.color ?? 'w');
  let pasted = $state('');
  let pasteError = $state('');
  let engine = $state<EngineStatus>('idle');
  let lines = $state<EngineLine[]>([]);
  let evalNow = $state<PositionEval | null>(null);
  let thinking = $state(false);
  const stop = watchEngineStatus((s) => (engine = s));
  onDestroy(stop);

  /** Positions along the line: index i is after i moves. */
  const line = $derived.by(() => {
    const g = new Chess(startFen);
    const fens = [g.fen()];
    const sans: string[] = [];
    const lasts: ([string, string] | null)[] = [null];
    for (const uci of moves) {
      try {
        const m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        fens.push(g.fen());
        sans.push(m.san);
        lasts.push([m.from, m.to]);
      } catch {
        break;
      }
    }
    return { fens, sans, lasts };
  });
  const fen = $derived(line.fens[ply] ?? startFen);
  const turn = $derived<'w' | 'b'>(fen.split(' ')[1] === 'b' ? 'b' : 'w');
  const targets = $derived(legalTargets(new Chess(fen)));
  const whiteShare = $derived(evalNow ? whiteWinChance(evalNow) : 50);
  const startsBlack = $derived(startFen.split(' ')[1] === 'b');
  const rows = $derived.by(() => {
    type Cell = { san: string; ply: number };
    const out: { n: number; w?: Cell; b?: Cell }[] = [];
    const firstNumber = Number(startFen.split(' ')[5] ?? 1) || 1;
    line.sans.forEach((san, i) => {
      const half = i + (startsBlack ? 1 : 0);
      const n = firstNumber + Math.floor(half / 2);
      const cell = { san, ply: i + 1 };
      if (half % 2 === 0) out.push({ n, w: cell });
      else if (out.at(-1)?.n === n && !out.at(-1)!.b) out.at(-1)!.b = cell;
      else out.push({ n, b: cell });
    });
    return out;
  });

  function onmove(fromSq: string, to: string, promotion?: string) {
    const g = new Chess(fen);
    const legal = g.moves({ verbose: true }).filter((m) => m.from === fromSq && m.to === to);
    if (legal.length === 0) return;
    const uci = fromSq + to + (legal.some((m) => m.promotion) ? (promotion ?? 'q') : '');
    play(uci);
  }

  function play(uci: string) {
    if (moves[ply] === uci) {
      ply += 1;
      return;
    }
    moves = [...moves.slice(0, ply), uci];
    ply = moves.length;
  }

  function go(to: number) {
    ply = Math.max(0, Math.min(line.fens.length - 1, to));
  }

  function setPosition(next: string) {
    startFen = next;
    moves = [];
    ply = 0;
    orientation = next.split(' ')[1] === 'b' ? 'b' : 'w';
  }

  function loadPasted() {
    const g = gameAt(pasted.trim());
    if (!g) {
      pasteError = t('play.badFen');
      return;
    }
    pasteError = '';
    setPosition(g.fen());
    pasted = '';
  }

  function playBot() {
    chess.startFen = fen;
    navigate({ name: 'play' });
  }

  // The engine looks at each position the board stops on; a newer position cancels the wait.
  let generation = 0;
  $effect(() => {
    const at = fen;
    const mine = (generation += 1);
    lines = [];
    const over = terminalEval(at);
    if (over) {
      evalNow = over;
      thinking = false;
      return;
    }
    thinking = true;
    const timer = setTimeout(async () => {
      const r = await analyse(at, { depth: 18, movetime: 1500, multipv: 3 });
      if (mine !== generation) return;
      thinking = false;
      if (!r) return;
      lines = r.lines;
      evalNow = toPositionEval(at, r.lines);
    }, 250);
    return () => clearTimeout(timer);
  });

  /** A line's score from White's side, as "+0.4" or "M3". */
  function score(l: EngineLine): string {
    const sign = turn === 'b' ? -1 : 1;
    return formatEval(l.mate !== undefined ? { mate: l.mate * sign } : { cp: (l.cp ?? 0) * sign });
  }

  function onKey(e: KeyboardEvent) {
    if (typingIn(e.target)) return;
    if (e.key === 'ArrowLeft') go(ply - 1);
    else if (e.key === 'ArrowRight') go(ply + 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(line.fens.length - 1);
    else return;
    e.preventDefault();
  }
  onMount(() => window.addEventListener('keydown', onKey));
  onDestroy(() => window.removeEventListener('keydown', onKey));
</script>

<div class="cf-analysis">
  <div class="cf-analysis-board">
    <div class="cf-review-boardrow">
      <div class="cf-evalbar" class:flip={orientation === 'b'} role="img" aria-label={t('review.evalLabel', { value: formatEval(evalNow) })} data-testid="analysis-eval">
        <span class="white" style:height={whiteShare + '%'}></span>
        <span class="cf-evalbar-text" class:top={(orientation === 'w') === whiteShare < 50}>{formatEval(evalNow)}</span>
      </div>
      <div class="cf-review-boardcell">
        <ChessBoard
          {fen}
          {orientation}
          movable={turn}
          {targets}
          lastMove={line.lasts[ply] ?? null}
          sound={chessPrefs.sounds}
          label={t('analysis.boardLabel')}
          annotate
          {onmove}
        />
      </div>
    </div>
    <div class="cf-analysis-nav" role="group" aria-label={t('review.navLabel')}>
      <button type="button" class="btn" onclick={() => go(0)} disabled={ply === 0} aria-label={t('chess.first')}>«</button>
      <button type="button" class="btn" onclick={() => go(ply - 1)} disabled={ply === 0} aria-label={t('chess.back')}>‹</button>
      <button type="button" class="btn" onclick={() => go(ply + 1)} disabled={ply >= line.fens.length - 1} aria-label={t('chess.next')}>›</button>
      <button type="button" class="btn" onclick={() => go(line.fens.length - 1)} disabled={ply >= line.fens.length - 1} aria-label={t('chess.last')}>»</button>
      <button type="button" class="btn" onclick={() => (orientation = orientation === 'w' ? 'b' : 'w')}>{t('chess.flip')}</button>
    </div>
  </div>

  <aside class="cf-analysis-side" aria-label={t('analysis.panel')}>
    <section class="cf-analysis-lines" aria-labelledby="cf-lines-title">
      <h2 id="cf-lines-title" class="cf-analysis-h">{t('analysis.engine')}</h2>
      {#if engine === 'failed'}
        <p class="muted small">{t('review.engineMissing')}</p>
      {:else if evalNow?.over}
        <p class="muted small">{t('analysis.over')}</p>
      {:else if lines.length === 0}
        <p class="muted small" role="status">{engine === 'ready' || thinking ? t('analysis.thinking') : t('bots.engineLoading')}</p>
      {:else}
        <ol class="cf-engine-lines" data-testid="engine-lines">
          {#each lines as l, i (i)}
            <li>
              <button type="button" class="cf-engine-line" onclick={() => play(l.move)} title={t('analysis.playLine')}>
                <span class="cf-engine-score" data-side={score(l).startsWith('-') ? 'b' : 'w'}>{score(l)}</span>
                <span class="cf-engine-moves">{sanLine(fen, l.pv, 8).join(' ')}</span>
              </button>
            </li>
          {/each}
        </ol>
        <p class="muted small">{t('analysis.depth', { n: lines[0]?.depth ?? 0 })}</p>
      {/if}
    </section>

    <section aria-labelledby="cf-moves-title">
      <h2 id="cf-moves-title" class="cf-analysis-h">{t('bots.moves')}</h2>
      {#if rows.length === 0}<p class="muted small">{t('analysis.noMoves')}</p>{/if}
      <ol class="cf-score-sheet cf-analysis-sheet" data-testid="analysis-moves" hidden={rows.length === 0}>
        {#each rows as row, i (i)}
          <li>
            <span class="n">{row.n}.</span>
            {#if row.w}<button type="button" class="cf-sheet-move" class:on={ply === row.w.ply} onclick={() => go(row.w!.ply)}><SanText san={row.w.san} color="w" /></button>{:else}<span>…</span>{/if}
            {#if row.b}<button type="button" class="cf-sheet-move" class:on={ply === row.b.ply} onclick={() => go(row.b!.ply)}><SanText san={row.b.san} color="b" /></button>{:else}<span></span>{/if}
          </li>
        {/each}
      </ol>
    </section>

    <div class="cf-puzzle-actions">
      <button type="button" class="btn primary" onclick={playBot}>{t('analysis.playBot')}</button>
      <button type="button" class="btn" onclick={() => setPosition(START_FEN)}>{t('analysis.reset')}</button>
    </div>

    <details class="cf-analysis-fen">
      <summary>{t('play.fromPosition')}</summary>
      <label for="analysis-fen">{t('play.fenLabel')}</label>
      <input id="analysis-fen" type="text" bind:value={pasted} placeholder="r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3" autocomplete="off" spellcheck="false" />
      {#if pasteError}<p class="field-error">{pasteError}</p>{/if}
      <button type="button" class="btn" onclick={loadPasted} disabled={pasted.trim() === ''}>{t('play.load')}</button>
      <p class="muted small cf-analysis-current">{t('analysis.thisPosition')} <code>{fen}</code></p>
    </details>
  </aside>
</div>
