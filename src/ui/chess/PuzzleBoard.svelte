<script lang="ts">
  // One puzzle from the puzzle set. The opponent's move that sets it up is played first, then the
  // player finds the rest. A wrong move is shown, reported and taken back; the screen around the
  // board decides what a mistake costs.
  import { untrack } from 'svelte';
  import { Chess } from 'chess.js';
  import ChessBoard from './ChessBoard.svelte';
  import { judgeMove, legalTargets, sideToMove, type BoardArrow as Arrow } from '../../core/chess.ts';
  import { puzzleStart, type Puzzle } from '../../core/puzzles.ts';
  import { chessPrefs } from './prefs.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let {
    puzzle,
    hint = 0,
    reveal = false,
    delay = 500,
    onmistake,
    onsolved,
    onshown
  }: {
    puzzle: Puzzle;
    /** 1 marks the piece to move, 2 also draws the move. */
    hint?: number;
    /** Play the rest of the solution on the board. */
    reveal?: boolean;
    /** The pause before the set-up move, in ms. */
    delay?: number;
    onmistake?: () => void;
    onsolved?: () => void;
    onshown?: () => void;
  } = $props();

  const start = untrack(() => puzzleStart(puzzle));
  const me = sideToMove(start.fen);
  const line = [start.setup, ...start.solution];
  const game = new Chess(start.before);

  let fen = $state(start.before);
  let ply = $state(0);
  let lastMove = $state<[string, string] | null>(null);
  let marks = $state<Record<string, 'good' | 'bad' | 'hint'>>({});
  let status = $state<'setup' | 'turn' | 'good' | 'wrong' | 'solved' | 'shown'>('setup');
  let busy = $state(true);

  const finished = $derived(status === 'solved' || status === 'shown');
  const played = $derived(line.slice(1, ply));
  const expected = $derived(finished || busy ? undefined : line[ply]);
  const targets = $derived(busy || finished ? new Map<string, string[]>() : legalTargets(new Chess(fen)));
  const hintMarks = $derived<Record<string, 'hint'>>(expected && hint >= 1 ? { [expected.slice(0, 2)]: 'hint' } : {});
  const hintArrows = $derived<Arrow[]>(expected && hint >= 2 ? [{ from: expected.slice(0, 2), to: expected.slice(2, 4), tone: 'hint' }] : []);
  const total = Math.ceil(start.solution.length / 2);
  const doneMoves = $derived(Math.ceil(played.length / 2));

  const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

  function apply(uci: string): void {
    const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    fen = game.fen();
    lastMove = [move.from, move.to];
  }

  // The set-up move, after a short pause so the player sees where it came from.
  $effect(() => {
    untrack(() => {
      void wait(delay).then(() => {
        apply(start.setup);
        ply = 1;
        status = 'turn';
        busy = false;
      });
    });
  });

  async function onmove(from: string, to: string, promotion?: string) {
    if (busy || finished) return;
    const legal = game.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);
    if (legal.length === 0) return;
    let uci = from + to + (promotion ?? '');
    if (legal.some((m) => m.promotion) && !promotion) uci = from + to + 'q';
    const step = judgeMove({ fen: start.fen, solution: start.solution }, played, uci);
    busy = true;
    if (step.kind === 'wrong') {
      const before = fen;
      const beforeLast = lastMove;
      apply(uci);
      marks = { [from]: 'bad', [to]: 'bad' };
      status = 'wrong';
      onmistake?.();
      await wait(800);
      game.undo();
      fen = before;
      lastMove = beforeLast;
      marks = {};
      if (status === 'wrong') status = 'turn';
      busy = false;
      return;
    }
    apply(uci);
    marks = { [to]: 'good' };
    if (step.kind === 'solved') {
      ply = line.length;
      status = 'solved';
      busy = false;
      onsolved?.();
      return;
    }
    ply += 1;
    status = 'good';
    await wait(450);
    apply(step.reply);
    ply += 1;
    marks = {};
    status = 'turn';
    busy = false;
  }

  let revealing = false;
  $effect(() => {
    if (!reveal || revealing || finished) return;
    revealing = true;
    untrack(() => void playSolution());
  });

  async function playSolution() {
    while (busy) await wait(100);
    busy = true;
    for (let i = ply; i < line.length; i += 1) {
      await wait(i === ply ? 150 : 650);
      apply(line[i] as string);
      marks = (i - 1) % 2 === 0 ? { [(line[i] as string).slice(2, 4)]: 'good' } : {};
    }
    ply = line.length;
    status = 'shown';
    busy = false;
    onshown?.();
  }

  const side = t(me === 'w' ? 'chess.white' : 'chess.black');
</script>

<div class="cf-puzzle" data-testid="puzzle-board" data-puzzle={puzzle.id} data-status={status}>
  <p class="cf-puzzle-status" class:good={status === 'good' || status === 'solved'} class:bad={status === 'wrong'} role="status">
    <span class="cf-turn" data-color={me} aria-hidden="true"></span>
    {#if status === 'setup'}
      {t('puzzles.watch')}
    {:else if status === 'wrong'}
      {t('puzzles.wrong')}
    {:else if status === 'good'}
      {t('chess.goodMove')}
    {:else if status === 'solved'}
      {t('chess.solved')}
    {:else if status === 'shown'}
      {t('chess.solutionShown')}
    {:else if total > 1}
      {t('chess.toMoveOf', { side, n: doneMoves + 1, total })}
    {:else}
      {t('chess.toMove', { side })}
    {/if}
  </p>
  <ChessBoard
    {fen}
    orientation={me}
    movable={busy || finished ? null : me}
    {targets}
    {lastMove}
    marks={{ ...hintMarks, ...marks }}
    arrows={hintArrows}
    sound={chessPrefs.sounds}
    label={t('puzzles.boardLabel')}
    {onmove}
  />
</div>
