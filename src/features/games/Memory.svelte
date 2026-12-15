<script lang="ts">
  // Memory: six terms and their meanings face down. Turn two at a time; a term and its own meaning
  // stay open. Fewest moves wins. Help: one look at every card for three seconds.
  import { onDestroy } from 'svelte';
  import ArcadeHead from './ArcadeHead.svelte';
  import StudyBar from './StudyBar.svelte';
  import StudyHelp from './StudyHelp.svelte';
  import StudyRecap from './StudyRecap.svelte';
  import StudyEmpty from './StudyEmpty.svelte';
  import { RoundKeeper } from './roundKeeper.svelte.ts';
  import { focusFor, gameTerms, newSeed, studyRecord } from './studyStore.svelte.ts';
  import { focusOrder } from '../../core/termFocus.ts';
  import { MEMORY_PAIRS, dealMemory, flipCard, memoryDone, memoryMiss, pairOf, seededRng } from '../../core/studyGames.ts';
  import { formatTime } from '../../core/arcade.ts';
  import { chess } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const MEMORY_CLUE = 110;
  const keeper = new RoundKeeper(
    'memory',
    (courseId, moduleId, help) => {
      const rng = seededRng(newSeed());
      const all = gameTerms('memory', courseId, moduleId);
      // Short meanings fit a card on a phone; long ones only when there aren't enough short ones.
      const short = all.filter((x) => x.clue.length <= MEMORY_CLUE);
      const terms = focusOrder(short.length >= MEMORY_PAIRS ? short : all, focusFor(courseId), rng).slice(0, MEMORY_PAIRS);
      if (terms.length < 2) return null;
      return { courseId, ...(moduleId ? { moduleId } : {}), terms, help, ms: 0, at: new Date().toISOString(), memory: dealMemory(terms.length, rng) };
    },
    (r) => (r.memory?.moves ?? 0) > 0 || (r.memory?.up.length ?? 0) > 0
  );

  const round = $derived(keeper.round);
  const mem = $derived(round?.memory);
  const stats = $derived(chess.record.arcade?.study?.memory ?? studyRecord().memory);
  let peeking = $state(false);
  let peeked = $state(false);
  let backTimer: ReturnType<typeof setTimeout> | undefined;
  let peekTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => {
    clearTimeout(backTimer);
    clearTimeout(peekTimer);
  });
  keeper.onNewRound = () => {
    clearTimeout(backTimer);
    clearTimeout(peekTimer);
    peeked = false;
    peeking = false;
  };

  function flip(card: number) {
    const r = keeper.round;
    if (!r?.memory || keeper.end || peeking) return;
    clearTimeout(backTimer);
    const next = flipCard(r.memory, card);
    if (next === r.memory) return;
    r.memory = next;
    if (memoryDone(next)) {
      void keeper.finish(true, { moves: next.moves, full: r.terms.length === MEMORY_PAIRS });
      return;
    }
    // A miss stays up long enough to read both cards, or until the next tap.
    if (memoryMiss(next)) backTimer = setTimeout(() => { if (keeper.round?.memory) keeper.round.memory = { ...keeper.round.memory, up: [] }; }, 1600);
    void keeper.save();
  }

  function peek() {
    if (peeked || keeper.end) return;
    keeper.helped();
    peeked = true;
    peeking = true;
    peekTimer = setTimeout(() => (peeking = false), 3000);
    void keeper.save();
  }

  async function again() {
    await keeper.next();
  }

  function faceUp(card: number): boolean {
    if (!mem) return false;
    return peeking || mem.up.includes(card) || mem.matched.includes(pairOf(mem, card));
  }

  function cardLabel(card: number): string {
    if (!mem || !round) return '';
    const term = round.terms[pairOf(mem, card)]!;
    const isTerm = mem.order[card]! % 2 === 0;
    if (!faceUp(card)) return t('memory.cardDown', { n: card + 1 });
    const text = isTerm ? term.term : term.clue;
    return mem.matched.includes(pairOf(mem, card)) ? t('memory.cardMatched', { text }) : text;
  }
</script>

<section class="cf-arcade cf-study cf-memory" data-testid="game-memory">
  <ArcadeHead title={t('memory.title')} />

  {#if keeper.choices.length === 0}
    <StudyEmpty need={t('memory.need')} />
  {:else if round && mem}
    <StudyBar {keeper} />

    <div class="cf-arcade-stats">
      <span class="cf-arcade-stat" data-testid="memory-moves">{t('memory.moves', { n: mem.moves })}</span>
      <span class="cf-arcade-stat cf-arcade-time">{formatTime(keeper.elapsed)}</span>
      {#if stats.bestMoves !== undefined}<span class="cf-arcade-best">{t('memory.best', { n: stats.bestMoves })}</span>{/if}
    </div>

    <div class="cf-memory-grid" data-pairs={round.terms.length} role="group" aria-label={t('memory.boardLabel')}>
      {#each mem.order as value, card (card)}
        {@const term = round.terms[value >> 1]!}
        {@const up = faceUp(card)}
        <button
          type="button"
          class="cf-memory-card"
          class:up
          class:matched={mem.matched.includes(value >> 1)}
          class:miss={memoryMiss(mem) && mem.up.includes(card)}
          data-card={card}
          data-pair={value >> 1}
          aria-label={cardLabel(card)}
          onclick={() => flip(card)}
        >
          <span class="cf-memory-back" aria-hidden="true"></span>
          <span class="cf-memory-face" class:term={value % 2 === 0} aria-hidden="true">
            {#if up}<span>{value % 2 === 0 ? term.term : term.clue}</span>{/if}
          </span>
        </button>
      {/each}
    </div>

    {#if keeper.end}
      <div class="cf-arcade-result" role="status" data-testid="memory-result" data-won="true">
        <p class="cf-arcade-result-title">{t('memory.done', { n: keeper.end.moves ?? 0, time: formatTime(keeper.end.ms) })}</p>
        {#if keeper.end.newBest}<p class="cf-arcade-newbest">{t('memory.newBest')}</p>{:else if round.help}<p class="muted small">{t('arcade.helpNoRecord')}</p>{/if}
        <div class="cf-arcade-result-actions">
          <button type="button" class="btn primary" onclick={again}>{t('study.nextRound')}</button>
        </div>
      </div>
      <StudyRecap terms={round.terms} courseId={round.courseId} />
    {:else}
      <div class="cf-arcade-controls">
        {#if round.help}<button type="button" class="btn" onclick={peek} disabled={peeked}>{t('memory.peek')}</button>{/if}
        <button type="button" class="btn" onclick={again}>{t('study.newRound')}</button>
      </div>
    {/if}

    <StudyHelp {keeper} on={t('memory.helpOn')} off={t('memory.helpOff')} />
    <p class="muted small cf-arcade-howto">{t('memory.howto')}</p>
  {:else}
    <StudyEmpty need={t('memory.need')} />
  {/if}
</section>
