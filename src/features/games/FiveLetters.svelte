<script lang="ts">
  // Five letters: an everyday five-letter word in six tries. The daily word is the same for
  // everyone on a given day; practice gives a new word each round. English or German.
  import { onDestroy, onMount } from 'svelte';
  import ArcadeHead from './ArcadeHead.svelte';
  import LetterKeys from './LetterKeys.svelte';
  import { arcadeRecord, saveArcade } from '../play/chessStore.svelte.ts';
  import { report } from '../leaderboard/leaderboard.svelte.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { app } from '../../core/state.svelte.ts';
  import { dayKey } from '../../core/activity.ts';
  import {
    FIVE_LANGS,
    WORD_LENGTH,
    checkGuess,
    dailyWord,
    emptyFive,
    isOver,
    isWon,
    liveStreak,
    loadWords,
    normalizeWord,
    recordFive,
    type FiveLang,
    type FiveRecord,
    type FiveRound,
    type WordList
  } from '../../core/fiveLetters.ts';
  import { GUESS_TRIES, keyMarks, keyboardRows, markGuess } from '../../core/studyGames.ts';
  import { fiveShare } from '../../core/dailyChallenge.ts';
  import ShareResult from '../../ui/ShareResult.svelte';
  import { typingIn } from '../../ui/keys.ts';
  import { t } from '../../i18n/i18n.ts';

  const today = dayKey(new Date());
  const saved = arcadeRecord().five ?? emptyFive();

  let record = $state<FiveRecord>(saved);
  const startLang: FiveLang = saved.lang ?? (app.settings.uiLanguage === 'de' ? 'de' : 'en');
  let lang = $state<FiveLang>(startLang);
  // Once today's word is done, the game opens on practice.
  const doneToday = (r: FiveRecord, l: FiveLang) => r.daily[l]?.day === today && isOver(r.daily[l]!);
  let mode = $state<'daily' | 'practice'>(doneToday(saved, startLang) ? 'practice' : 'daily');
  let list = $state<WordList | null>(null);
  let round = $state<FiveRound | null>(null);
  let typed = $state<string[]>([]);
  let shake = $state(false);
  let note = $state('');
  let noteTimer: ReturnType<typeof setTimeout> | undefined;

  const over = $derived(round ? isOver(round) : false);
  const won = $derived(round ? isWon(round) : false);
  const stats = $derived(record.stats[lang]);
  const streak = $derived(liveStreak(stats, today));
  const rows = $derived(keyboardRows(lang));
  const marks = $derived(round ? keyMarks(round.answer, round.guesses) : new Map());
  const most = $derived(Math.max(1, ...stats.tries));

  async function save(next: FiveRecord, check = false) {
    record = next;
    await saveArcade({ ...arcadeRecord(), five: $state.snapshot(next) as FiveRecord }, check);
  }

  function fresh(words: WordList, m: 'daily' | 'practice', avoid?: string): FiveRound {
    if (m === 'daily') return { lang, answer: dailyWord(words, today), guesses: [], day: today, at: new Date().toISOString() };
    const pool = words.answers.filter((w) => w !== avoid);
    return { lang, answer: pool[Math.floor(Math.random() * pool.length)]!, guesses: [], at: new Date().toISOString() };
  }

  /** Opens the daily word or the practice word for the current language, as saved if it can be. */
  async function open() {
    const want = lang;
    const words = await loadWords(want);
    if (want !== lang) return;
    list = words;
    typed = [];
    note = '';
    if (mode === 'daily') {
      const d = record.daily[lang];
      round = d?.day === today ? d : fresh(words, 'daily');
    } else {
      const p = record.practice;
      round = p && p.lang === lang ? p : fresh(words, 'practice');
    }
  }

  /** After switching, Enter must send the next guess rather than go to the switch. */
  const letGo = () => (document.activeElement as HTMLElement | null)?.blur();

  function setLang(next: FiveLang) {
    letGo();
    if (next === lang) return;
    lang = next;
    void save({ ...record, lang: next });
    void open();
  }
  function setMode(next: 'daily' | 'practice') {
    letGo();
    if (next === mode) return;
    mode = next;
    void open();
  }

  function flash(text: string) {
    note = text;
    shake = true;
    setTimeout(() => (shake = false), 400);
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => (note = ''), 2200);
  }

  function letter(ch: string) {
    if (!round || over || typed.length >= WORD_LENGTH) return;
    typed = [...typed, ch];
  }
  function back() {
    if (round && !over) typed = typed.slice(0, -1);
  }

  async function enter() {
    if (!round || !list || over) return;
    const guess = normalizeWord(typed.join(''));
    const problem = checkGuess(list, guess);
    if (problem === 'short') return flash(t('five.short'));
    if (problem === 'unknown') return flash(t('five.unknown'));
    const next: FiveRound = { ...round, guesses: [...round.guesses, guess], at: new Date().toISOString() };
    round = next;
    typed = [];
    note = '';
    if (isOver(next)) {
      await save(recordFive(record, next), true);
      // Only the daily word counts: it is the same word for everyone that day.
      if (next.day && isWon(next)) void report('five', 1, { tries: next.guesses.length, lang: next.lang }, undefined, `five-${next.lang}-${next.day}`);
    } else if (next.day) {
      await save({ ...record, daily: { ...record.daily, [lang]: next } });
    } else {
      await save({ ...record, practice: next });
    }
  }

  async function nextPractice() {
    letGo();
    if (!list) return;
    const r = fresh(list, 'practice', round?.answer);
    mode = 'practice';
    typed = [];
    round = r;
    await save({ ...record, practice: r });
  }

  function onKey(e: KeyboardEvent) {
    if (typingIn(e.target) || e.metaKey || e.ctrlKey || e.altKey || over) return;
    if (e.key === 'Enter') {
      const on = (e.target as HTMLElement | null)?.closest('button, a, select');
      if (on && !on.closest('.cf-lkeys')) return;
      void enter();
    } else if (e.key === 'Backspace') back();
    else {
      const up = e.key.toLocaleUpperCase('de-DE');
      if (up.length !== 1 || !/\p{L}/u.test(up)) return;
      letter(up);
    }
    e.preventDefault();
  }
  onMount(() => {
    window.addEventListener('keydown', onKey);
    void open();
  });
  onDestroy(() => {
    window.removeEventListener('keydown', onKey);
    clearTimeout(noteTimer);
  });

  const tryLabel = (g: string) => {
    const m = markGuess(round!.answer, g);
    return [...g].map((ch, i) => `${ch} ${t('keys.mark.' + m[i])}`).join(', ');
  };
</script>

<section class="cf-arcade cf-study cf-guess cf-five" data-testid="game-five">
  <ArcadeHead title={t('five.title')} />

  <div class="cf-five-bar">
    <div class="cf-five-modes" role="group" aria-label={t('five.mode')}>
      <button type="button" class="btn" aria-pressed={mode === 'daily'} onclick={() => setMode('daily')} data-testid="five-daily">{t('five.daily')}</button>
      <button type="button" class="btn" aria-pressed={mode === 'practice'} onclick={() => setMode('practice')} data-testid="five-practice">{t('five.practice')}</button>
    </div>
    <label class="cf-study-pick">
      <span>{t('five.language')}</span>
      <select value={lang} onchange={(e) => setLang(e.currentTarget.value as FiveLang)} data-testid="five-lang">
        {#each FIVE_LANGS as l (l)}<option value={l}>{t('five.lang.' + l)}</option>{/each}
      </select>
    </label>
  </div>

  <div class="cf-arcade-stats">
    {#if mode === 'daily'}
      <span class="cf-arcade-stat" data-testid="five-streak">{t('five.streak', { n: streak })}</span>
      {#if stats.bestStreak > 0}<span class="cf-arcade-best">{t('guess.bestStreak', { n: stats.bestStreak })}</span>{/if}
    {:else}
      <span class="cf-arcade-stat" data-testid="five-solved">{t('five.solvedCount', { n: record.practiceWon, total: record.practicePlayed })}</span>
    {/if}
  </div>

  {#if round}
    <div class="cf-guess-board" style:--n={WORD_LENGTH} class:shake data-testid="five-board" data-lang={round.lang}>
      {#each Array(GUESS_TRIES) as _, row (row)}
        {@const g = round.guesses[row]}
        {@const live = row === round.guesses.length && !over}
        {#if g}
          {@const m = markGuess(round.answer, g)}
          <div class="cf-guess-row done" role="img" aria-label={t('guess.tryLabel', { n: row + 1, text: tryLabel(g) })}>
            {#each [...g] as ch, i (i)}<span class="cf-guess-box" data-mark={m[i]}>{ch}</span>{/each}
          </div>
        {:else}
          <div class="cf-guess-row" class:live aria-hidden={!live} aria-live={live ? 'polite' : undefined}>
            {#each Array(WORD_LENGTH) as _, i (i)}
              <span class="cf-guess-box" class:filled={live && typed[i] !== undefined}>{live ? (typed[i] ?? '') : ''}</span>
            {/each}
          </div>
        {/if}
      {/each}
    </div>
    <p class="cf-five-note" role="status" data-testid="five-note">{note}</p>

    {#if over}
      <div class="cf-arcade-result" role="status" data-testid="five-result" data-won={won}>
        <p class="cf-arcade-result-title">{won ? t('guess.won', { n: round.guesses.length }) : t('five.lost', { word: round.answer })}</p>
        {#if round.day}<p class="muted small">{t('five.tomorrow')}</p>{/if}
        <div class="cf-arcade-result-actions">
          <button type="button" class="btn primary" onclick={nextPractice} data-testid="five-next">{round.day ? t('five.practiceNow') : t('five.nextWord')}</button>
        </div>
        {#if round.day}{@const answer = round.answer}<ShareResult text={fiveShare(t('five.title'), round.day, round.guesses.map((g) => markGuess(answer, g)), won, GUESS_TRIES, app.settings.uiLanguage)} />{/if}
      </div>
      {#if round.day && stats.won > 0}
        <div class="cf-five-tries" data-testid="five-tries">
          <p class="cf-five-tries-title">{t('five.tries')}</p>
          <ol>
            {#each stats.tries as n, i (i)}
              <li class:now={won && round.guesses.length === i + 1}>
                <span>{i + 1}</span>
                <span class="cf-five-bar-fill" style:--w={n / most}><span>{n}</span></span>
              </li>
            {/each}
          </ol>
        </div>
      {/if}
    {:else}
      <LetterKeys {rows} {marks} onletter={letter} onenter={() => void enter()} onback={back} />
    {/if}
  {:else}
    <div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>{t('app.loading')}</span></div>
  {/if}

  <p class="muted small cf-arcade-howto">{t('five.howto')}</p>
  <LbPanel board="five" />
</section>
