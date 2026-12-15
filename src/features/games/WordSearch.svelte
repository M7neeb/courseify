<script lang="ts">
  // Word search: the course's terms hidden in a grid, across, down or diagonally, either way round.
  // The list gives their meanings; find the term that fits. Drag over a word, or tap its first and
  // last letter. Help: the list shows the terms themselves.
  import ArcadeHead from './ArcadeHead.svelte';
  import StudyBar from './StudyBar.svelte';
  import StudyHelp from './StudyHelp.svelte';
  import StudyRecap from './StudyRecap.svelte';
  import StudyEmpty from './StudyEmpty.svelte';
  import { RoundKeeper } from './roundKeeper.svelte.ts';
  import { focusFor, gameTerms, newSeed, studyRecord } from './studyStore.svelte.ts';
  import { focusOrder } from '../../core/termFocus.ts';
  import { lineBetween, makeWordSearch, seededRng, wordAt } from '../../core/studyGames.ts';
  import { formatTime } from '../../core/arcade.ts';
  import { chess } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const WORDS = 8;
  /** Rounds with at least this many words can set a best time. */
  const FULL = 6;

  const keeper = new RoundKeeper(
    'wordsearch',
    (courseId, moduleId, help) => {
      const rng = seededRng(newSeed());
      const picked = focusOrder(gameTerms('wordsearch', courseId, moduleId), focusFor(courseId), rng).slice(0, WORDS);
      if (picked.length < 2) return null;
      const ws = makeWordSearch(picked, rng);
      // Only the words that found a place are in the round.
      const terms = picked.filter((p) => ws.placed.some((x) => x.id === p.id));
      return { courseId, ...(moduleId ? { moduleId } : {}), terms, help, ms: 0, at: new Date().toISOString(), search: { ...ws, found: [] } };
    },
    (r) => (r.search?.found.length ?? 0) > 0
  );

  const round = $derived(keeper.round);
  const search = $derived(round?.search);
  const stats = $derived(chess.record.arcade?.study?.wordsearch ?? studyRecord().wordsearch);
  /** Square -> the colour slot of the found word it belongs to. */
  const foundCells = $derived.by(() => {
    const out = new Map<number, number>();
    if (!search) return out;
    search.found.forEach((id, k) => search.placed.find((p) => p.id === id)?.cells.forEach((c) => out.set(c, k % 5)));
    return out;
  });

  let anchor = $state<number | null>(null);
  let drag = $state<{ from: number; to: number; moved: boolean } | null>(null);
  let missed = $state<number[]>([]);
  keeper.onNewRound = () => {
    anchor = null;
    drag = null;
    missed = [];
  };
  const line = $derived(search && drag ? (lineBetween(search.size, drag.from, drag.to) ?? [drag.from]) : []);

  function cellAt(e: PointerEvent): number | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]');
    return el ? Number(el.dataset.cell) : null;
  }

  function down(e: PointerEvent) {
    const cell = cellAt(e);
    if (cell === null || keeper.end) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag = { from: cell, to: cell, moved: false };
  }
  function move(e: PointerEvent) {
    if (!drag || !search) return;
    const cell = cellAt(e);
    if (cell === null || cell === drag.to) return;
    // Only straight lines: a square off the line keeps the last good end.
    if (lineBetween(search.size, drag.from, cell)) drag = { ...drag, to: cell, moved: true };
  }
  function up() {
    const d = drag;
    drag = null;
    if (!d) return;
    if (d.moved && d.to !== d.from) {
      anchor = null;
      tryLine(d.from, d.to);
    } else tap(d.from);
  }

  /** Tap a first letter, then a last one. Also what Enter or Space on a square does. */
  function tap(cell: number) {
    if (keeper.end) return;
    if (anchor === null || anchor === cell) {
      anchor = anchor === cell ? null : cell;
      return;
    }
    const from = anchor;
    anchor = null;
    tryLine(from, cell);
  }

  let missTimer: ReturnType<typeof setTimeout> | undefined;
  function tryLine(from: number, to: number) {
    const r = keeper.round;
    if (!r?.search) return;
    const cells = lineBetween(r.search.size, from, to);
    const hit = cells ? wordAt(r.search, cells, r.terms, r.search.found) : undefined;
    if (!hit || !cells) {
      missed = cells ?? [from, to];
      clearTimeout(missTimer);
      missTimer = setTimeout(() => (missed = []), 500);
      return;
    }
    r.search.found = [...r.search.found, hit.id];
    if (r.search.found.length === r.terms.length) void keeper.finish(true, { full: r.terms.length >= FULL });
    else void keeper.save();
  }

  function onKeyCell(e: MouseEvent, cell: number) {
    // A click with no pointer behind it comes from the keyboard.
    if (e.detail === 0) tap(cell);
  }

  async function again() {
    await keeper.next();
  }

  const rowOf = (cell: number) => (search ? Math.floor(cell / search.size) + 1 : 0);
  const colOf = (cell: number) => (search ? (cell % search.size) + 1 : 0);
</script>

<section class="cf-arcade cf-study cf-words" data-testid="game-wordsearch">
  <ArcadeHead title={t('words.title')} />

  {#if round && search}
    <StudyBar {keeper} />

    <div class="cf-arcade-stats">
      <span class="cf-arcade-stat" data-testid="words-left">{t('words.found', { n: search.found.length, total: round.terms.length })}</span>
      <span class="cf-arcade-stat cf-arcade-time">{formatTime(keeper.elapsed)}</span>
      {#if stats.bestMs !== undefined}<span class="cf-arcade-best">{t('arcade.best', { time: formatTime(stats.bestMs) })}</span>{/if}
    </div>

    <div class="cf-words-layout">
      <div
        class="cf-words-grid"
        style:--n={search.size}
        role="group"
        aria-label={t('words.boardLabel', { n: search.size })}
        data-testid="words-grid"
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={() => (drag = null)}
      >
        {#each search.grid as letter, cell (cell)}
          <button
            type="button"
            class="cf-words-cell"
            class:on={line.includes(cell) || anchor === cell}
            class:miss={missed.includes(cell)}
            data-found={foundCells.get(cell)}
            data-cell={cell}
            aria-label={t('words.cell', { letter, row: rowOf(cell), col: colOf(cell) })}
            aria-pressed={anchor === cell}
            onclick={(e) => onKeyCell(e, cell)}
          >{letter}</button>
        {/each}
      </div>

      <ol class="cf-words-list" aria-label={t('words.listLabel')}>
        {#each round.terms as term (term.id)}
          {@const found = search.found.includes(term.id)}
          <li class:found data-slot={found ? search.found.indexOf(term.id) % 5 : undefined} data-testid="words-clue">
            {#if found}
              <strong>{term.term}</strong>
              <span>{term.clue}</span>
            {:else if round.help}
              <strong>{term.term}</strong>
            {:else}
              <span class="cf-words-len">{t('words.letters', { n: term.letters.length })}</span>
              <span>{term.clue}</span>
            {/if}
            {#if found}<span class="sr-only">{t('words.isFound')}</span>{/if}
          </li>
        {/each}
      </ol>
    </div>

    {#if keeper.end}
      <div class="cf-arcade-result" role="status" data-testid="words-result" data-won="true">
        <p class="cf-arcade-result-title">{t('words.done', { time: formatTime(keeper.end.ms) })}</p>
        {#if keeper.end.newBest}<p class="cf-arcade-newbest">{t('arcade.newBest')}</p>{:else if round.help}<p class="muted small">{t('arcade.helpNoRecord')}</p>{/if}
        <div class="cf-arcade-result-actions">
          <button type="button" class="btn primary" onclick={again}>{t('study.nextRound')}</button>
        </div>
      </div>
      <StudyRecap terms={round.terms} courseId={round.courseId} />
    {:else}
      <div class="cf-arcade-controls">
        <button type="button" class="btn" onclick={again}>{t('study.newRound')}</button>
      </div>
    {/if}

    <StudyHelp {keeper} on={t('words.helpOn')} off={t('words.helpOff')} />
    <p class="muted small cf-arcade-howto">{t('words.howto')}</p>
  {:else}
    <StudyEmpty need={t('words.need')} />
  {/if}
</section>
