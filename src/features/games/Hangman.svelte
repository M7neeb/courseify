<script lang="ts">
  // Hangman: find the term from its meaning one letter at a time; seven wrong letters lose the round.
  // Spaces, hyphens and digits are shown from the start. Help: show a letter.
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
  import { HANGMAN_MISSES, hangmanMask, hangmanMisses, hangmanWon, hintLetter, keyboardRows, seededRng, type LetterMark } from '../../core/studyGames.ts';
  import { typingIn } from '../../ui/keys.ts';
  import { chess } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let previous: string | undefined;
  const keeper = new RoundKeeper(
    'hangman',
    (courseId, moduleId, help) => {
      const terms = gameTerms('hangman', courseId, moduleId);
      const pool = terms.length > 1 ? terms.filter((x) => x.id !== previous) : terms;
      const term = focusOrder(pool, focusFor(courseId), seededRng(newSeed()))[0];
      if (!term) return null;
      return { courseId, ...(moduleId ? { moduleId } : {}), terms: [term], help, ms: 0, at: new Date().toISOString(), tried: [] };
    },
    (r) => (r.tried?.length ?? 0) > 0
  );

  const round = $derived(keeper.round);
  const term = $derived(round?.terms[0]);
  const tried = $derived(round?.tried ?? []);
  const misses = $derived(term ? hangmanMisses(term.letters, tried) : 0);
  const mask = $derived(term ? hangmanMask(term.term, tried) : []);
  const stats = $derived(chess.record.arcade?.study?.hangman ?? studyRecord().hangman);
  const rows = $derived(round ? keyboardRows(langOf(round.courseId), term?.letters) : []);
  const marks = $derived(new Map<string, LetterMark>(tried.map((ch) => [ch, term?.letters.includes(ch) ? 'right' : 'none'])));
  const used = $derived(new Set(tried));
  // The term split into words, so a line break never falls inside one.
  const words = $derived.by(() => {
    const out: { ch: string | null; i: number }[][] = [[]];
    mask.forEach((ch, i) => {
      if (term?.term[i] === ' ') out.push([]);
      else out.at(-1)!.push({ ch, i });
    });
    return out.filter((w) => w.length > 0);
  });

  function guess(letter: string) {
    const r = keeper.round;
    if (!r?.tried || !term || keeper.end || r.tried.includes(letter)) return;
    r.tried = [...r.tried, letter];
    if (hangmanWon(term.term, r.tried)) void keeper.finish(true);
    else if (hangmanMisses(term.letters, r.tried) >= HANGMAN_MISSES) void keeper.finish(false);
    else void keeper.save();
  }

  function hint() {
    const r = keeper.round;
    if (!r?.tried || !term || keeper.end) return;
    const letter = hintLetter(term.letters, r.tried);
    if (!letter) return;
    keeper.helped();
    guess(letter);
  }

  async function again() {
    previous = term?.id;
    await keeper.next();
  }

  function onKey(e: KeyboardEvent) {
    if (typingIn(e.target) || e.metaKey || e.ctrlKey || e.altKey || keeper.end) return;
    const up = e.key.toLocaleUpperCase('de-DE');
    if (up.length !== 1 || !/\p{L}/u.test(up)) return;
    e.preventDefault();
    guess(up);
  }
  onMount(() => window.addEventListener('keydown', onKey));
  onDestroy(() => window.removeEventListener('keydown', onKey));
</script>

<section class="cf-arcade cf-study cf-hangman" data-testid="game-hangman">
  <ArcadeHead title={t('hangman.title')} />

  {#if round && term}
    <StudyBar {keeper} />

    <div class="cf-arcade-stats">
      <span class="cf-arcade-stat" data-testid="hangman-left">{t('hangman.left', { n: HANGMAN_MISSES - misses })}</span>
      <span class="cf-arcade-stat">{t('guess.streak', { n: stats.streak })}</span>
      {#if stats.won > 0}<span class="cf-arcade-best">{t('hangman.won', { n: stats.won })}</span>{/if}
    </div>

    <div class="cf-hangman-top">
      <svg class="cf-hangman-art" viewBox="0 0 120 130" role="img" aria-label={t('hangman.artLabel', { n: misses, max: HANGMAN_MISSES })} data-misses={misses}>
        <g class="cf-hangman-frame">
          {#if misses >= 1}<path d="M10 122h70" />{/if}
          {#if misses >= 2}<path d="M30 122V10" />{/if}
          {#if misses >= 3}<path d="M30 10h52M30 32l20-22" />{/if}
          {#if misses >= 4}<path d="M82 10v18" />{/if}
        </g>
        <g class="cf-hangman-figure">
          {#if misses >= 5}<circle cx="82" cy="39" r="11" />{/if}
          {#if misses >= 6}<path d="M82 50v34M82 60l-15 12M82 60l15 12" />{/if}
          {#if misses >= 7}<path d="M82 84l-13 22M82 84l13 22" />{/if}
        </g>
      </svg>
      <div class="cf-study-clue">
        <span class="cf-study-clue-label">{t('study.clueHangman')}</span>
        <p data-testid="hangman-clue">{term.clue}</p>
      </div>
    </div>

    <p class="cf-hangman-word" aria-label={mask.map((c) => c ?? '_').join('')} data-testid="hangman-word">
      {#each words as word, w (w)}
        <span class="cf-hangman-chunk">
          {#each word as { ch, i } (i)}
            {@const missing = ch === null}
            <span class="cf-hangman-slot" class:blank={missing} class:reveal={!!keeper.end && !keeper.end.won && missing} class:sign={!/\p{L}/u.test(term.term[i] ?? '')}>
              {missing ? (keeper.end ? term.term[i] : '') : ch}
            </span>
          {/each}
        </span>
      {/each}
    </p>

    {#if keeper.end}
      <div class="cf-arcade-result" role="status" data-testid="hangman-result" data-won={keeper.end.won}>
        <p class="cf-arcade-result-title">{keeper.end.won ? t('hangman.saved') : t('guess.lost', { term: term.term })}</p>
        {#if keeper.end.won && round.help}<p class="muted small">{t('study.helpNoCount')}</p>{/if}
        <div class="cf-arcade-result-actions">
          <button type="button" class="btn primary" onclick={again}>{t('study.nextTerm')}</button>
        </div>
      </div>
      <StudyRecap terms={round.terms} courseId={round.courseId} />
    {:else}
      <LetterKeys {rows} {marks} {used} onletter={guess} />
      <div class="cf-arcade-controls">
        {#if round.help}<button type="button" class="btn" onclick={hint}>{t('study.showLetter')}</button>{/if}
        <button type="button" class="btn" onclick={again}>{t('study.skip')}</button>
      </div>
    {/if}

    <StudyHelp {keeper} on={t('hangman.helpOn')} off={t('hangman.helpOff')} />
    <p class="muted small cf-arcade-howto">{t('hangman.howto')}</p>
  {:else}
    <StudyEmpty need={t('hangman.need')} />
  {/if}
</section>
