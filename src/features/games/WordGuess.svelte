<script lang="ts">
  // Word guess: find the term from its meaning in six tries. Each try is marked letter by letter:
  // right place, in the word elsewhere, or not in it. Help: show one letter in its place.
  import { onDestroy, onMount } from 'svelte';
  import ArcadeHead from './ArcadeHead.svelte';
  import StudyBar from './StudyBar.svelte';
  import StudyHelp from './StudyHelp.svelte';
  import StudyRecap from './StudyRecap.svelte';
  import StudyEmpty from './StudyEmpty.svelte';
  import LetterKeys from './LetterKeys.svelte';
  import { RoundKeeper } from './roundKeeper.svelte.ts';
  import { focusFor, gameTerms, langOf, newSeed, studyRecord } from './studyStore.svelte.ts';
  import { focusOrder } from '../../core/termFocus.ts';
  import { GUESS_TRIES, keyMarks, keyboardRows, markGuess, seededRng } from '../../core/studyGames.ts';
  import { typingIn } from '../../ui/keys.ts';
  import { chess } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  /** The term just played, so the next round picks another. */
  let previous: string | undefined;
  const keeper = new RoundKeeper(
    'wordguess',
    (courseId, moduleId, help) => {
      const terms = gameTerms('wordguess', courseId, moduleId);
      // Not the same term twice running, when there is another.
      const pool = terms.length > 1 ? terms.filter((x) => x.id !== previous) : terms;
      const term = focusOrder(pool, focusFor(courseId), seededRng(newSeed()))[0];
      if (!term) return null;
      return { courseId, ...(moduleId ? { moduleId } : {}), terms: [term], help, ms: 0, at: new Date().toISOString(), guesses: [], hints: [] };
    },
    (r) => (r.guesses?.length ?? 0) > 0 || (r.hints?.length ?? 0) > 0
  );

  const round = $derived(keeper.round);
  const term = $derived(round?.terms[0]);
  const answer = $derived(term ? [...term.letters] : []);
  const guesses = $derived(round?.guesses ?? []);
  const hints = $derived(round?.hints ?? []);
  const stats = $derived(chess.record.arcade?.study?.wordguess ?? studyRecord().wordguess);
  const rows = $derived(round ? keyboardRows(langOf(round.courseId), term?.letters) : []);
  const marks = $derived(term ? keyMarks(term.letters, guesses) : new Map());
  let typed = $state<string[]>([]);
  keeper.onNewRound = () => (typed = []);
  let shake = $state(false);

  function letter(ch: string) {
    if (keeper.end || typed.length >= answer.length) return;
    typed = [...typed, ch];
  }
  function back() {
    if (!keeper.end) typed = typed.slice(0, -1);
  }
  function enter() {
    const r = keeper.round;
    if (!r?.guesses || !term || keeper.end) return;
    if (typed.length !== answer.length) {
      shake = true;
      setTimeout(() => (shake = false), 400);
      return;
    }
    const guess = typed.join('');
    r.guesses = [...r.guesses, guess];
    typed = [];
    if (guess === term.letters) void keeper.finish(true);
    else if (r.guesses.length >= GUESS_TRIES) void keeper.finish(false);
    else void keeper.save();
  }

  function hint() {
    const r = keeper.round;
    if (!r?.hints || !term || keeper.end) return;
    const known = new Set(r.hints);
    for (const g of r.guesses ?? []) markGuess(term.letters, g).forEach((m, i) => m === 'right' && known.add(i));
    const open = answer.map((_, i) => i).filter((i) => !known.has(i));
    if (open.length <= 1) return;
    keeper.helped();
    r.hints = [...r.hints, open[Math.floor(Math.random() * open.length)]!];
    // Typing goes on where it was; Enter must not press this button again.
    (document.activeElement as HTMLElement | null)?.blur();
    void keeper.save();
  }

  async function again() {
    previous = term?.id;
    await keeper.next();
  }

  function onKey(e: KeyboardEvent) {
    if (typingIn(e.target) || e.metaKey || e.ctrlKey || e.altKey || keeper.end) return;
    if (e.key === 'Enter') {
      // Enter on another focused button presses that button; after tapping a letter key it sends the guess.
      const on = (e.target as HTMLElement | null)?.closest('button, a, select');
      if (on && !on.closest('.cf-lkeys')) return;
      enter();
    } else if (e.key === 'Backspace') back();
    else {
      const up = e.key.toLocaleUpperCase('de-DE');
      if (up.length !== 1 || !/\p{L}/u.test(up)) return;
      letter(up);
    }
    e.preventDefault();
  }
  onMount(() => window.addEventListener('keydown', onKey));
  onDestroy(() => window.removeEventListener('keydown', onKey));

  const tryLabel = (g: string) => {
    const m = markGuess(term!.letters, g);
    return [...g].map((ch, i) => `${ch} ${t('keys.mark.' + m[i])}`).join(', ');
  };
</script>

<section class="cf-arcade cf-study cf-guess" data-testid="game-wordguess">
  <ArcadeHead title={t('guess.title')} />

  {#if round && term}
    <StudyBar {keeper} />

    <div class="cf-arcade-stats">
      <span class="cf-arcade-stat" data-testid="guess-streak">{t('guess.streak', { n: stats.streak })}</span>
      {#if stats.bestStreak > 0}<span class="cf-arcade-best">{t('guess.bestStreak', { n: stats.bestStreak })}</span>{/if}
    </div>

    <div class="cf-study-clue">
      <span class="cf-study-clue-label">{t('study.clue', { n: answer.length })}</span>
      <p data-testid="guess-clue">{term.clue}</p>
    </div>

    <div class="cf-guess-board" style:--n={answer.length} class:shake data-testid="guess-board">
      {#each Array(GUESS_TRIES) as _, row (row)}
        {@const g = guesses[row]}
        {@const live = row === guesses.length && !keeper.end}
        {#if g}
          {@const m = markGuess(term.letters, g)}
          <div class="cf-guess-row done" role="img" aria-label={t('guess.tryLabel', { n: row + 1, text: tryLabel(g) })}>
            {#each [...g] as ch, i (i)}<span class="cf-guess-box" data-mark={m[i]}>{ch}</span>{/each}
          </div>
        {:else}
          <div class="cf-guess-row" class:live aria-hidden={!live} aria-live={live ? 'polite' : undefined}>
            {#each answer as _, i (i)}
              {@const shown = live && typed[i] === undefined && hints.includes(i)}
              <span class="cf-guess-box" class:filled={live && typed[i] !== undefined} class:hinted={shown}>{live ? (typed[i] ?? (shown ? answer[i] : '')) : ''}</span>
            {/each}
          </div>
        {/if}
      {/each}
    </div>

    {#if keeper.end}
      <div class="cf-arcade-result" role="status" data-testid="guess-result" data-won={keeper.end.won}>
        <p class="cf-arcade-result-title">{keeper.end.won ? t('guess.won', { n: guesses.length }) : t('guess.lost', { term: term.term })}</p>
        {#if keeper.end.won && round.help}<p class="muted small">{t('study.helpNoCount')}</p>{/if}
        <div class="cf-arcade-result-actions">
          <button type="button" class="btn primary" onclick={again}>{t('study.nextTerm')}</button>
        </div>
      </div>
      <StudyRecap terms={round.terms} courseId={round.courseId} />
    {:else}
      <LetterKeys {rows} {marks} onletter={letter} onenter={enter} onback={back} />
      <div class="cf-arcade-controls">
        {#if round.help}<button type="button" class="btn" onclick={hint}>{t('study.showLetter')}</button>{/if}
        <button type="button" class="btn" onclick={again}>{t('study.skip')}</button>
      </div>
    {/if}

    <StudyHelp {keeper} on={t('guess.helpOn')} off={t('guess.helpOff')} />
    <p class="muted small cf-arcade-howto">{t('guess.howto')}</p>
  {:else}
    <StudyEmpty need={t('guess.need')} />
  {/if}
</section>
