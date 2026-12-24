<script lang="ts">
  // One sitting: today's cards of all decks or of one. A missed card comes back a few cards later
  // and again tomorrow. With nothing left for today, a deck can still be gone through for free.
  import { tick, untrack } from 'svelte';
  import { app } from '../../core/state.svelte.ts';
  import { afterAnswer, shuffleDeck } from '../../core/cards.ts';
  import { canTurn, type Side } from '../../core/cardPictures.ts';
  import CardFace from '../../ui/cards/CardFace.svelte';
  import { compareTyped, gradeCard, todaysCards, type CardGrade, type OwnCard } from '../../core/ownCards.ts';
  import { gradeOwnCard, own } from '../../core/ownCardsStore.svelte.ts';
  import SayButton from '../../ui/SayButton.svelte';
  import { sayAll } from '../../core/say.ts';
  import { t } from '../../i18n/i18n.ts';

  let { deck }: { deck?: string } = $props();

  let queue = $state.raw<OwnCard[]>([]);
  let runSize = $state(0);
  let missed = $state.raw(new Set<string>());
  let revealed = $state(false);
  // A run outside the schedule: it neither moves dates nor counts.
  let free = $state(false);

  // How this device likes to study: typing the answer, and asking from the back.
  const PREFS = 'courseify:ownCardsStudy';
  let typing = $state(false);
  let swapped = $state(false);
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as { typing?: unknown; swapped?: unknown };
    typing = saved.typing === true;
    swapped = saved.swapped === true;
  } catch {
    /* the defaults will do */
  }
  function keepPrefs() {
    revealed = false;
    typed = '';
    try {
      localStorage.setItem(PREFS, JSON.stringify({ typing, swapped }));
    } catch {
      /* not kept */
    }
  }
  let typed = $state('');
  let field = $state<HTMLInputElement>();
  let grades = $state<HTMLElement>();

  const mine = $derived(own.cards.filter((c) => deck === undefined || c.deck === deck));
  const back = $derived(deck === undefined ? '#/my-cards' : `#/my-cards/deck/${encodeURIComponent(deck)}`);

  function begin(cards: OwnCard[], outsideSchedule: boolean) {
    queue = shuffleDeck(cards, Math.floor(Math.random() * 2 ** 31));
    runSize = cards.length;
    missed = new Set();
    revealed = false;
    free = outsideSchedule;
  }
  untrack(() => {
    const today = todaysCards(own.cards, new Date(), deck);
    begin([...today.due, ...today.fresh], false);
  });

  const card = $derived(queue[0]);
  /** The side that is asked. A covered spot is always asked from its picture. */
  const shows = $derived<Side>(card && swapped && canTurn(card) ? 'back' : 'front');
  const answers = $derived<Side>(shows === 'front' ? 'back' : 'front');
  const wanted = $derived(card ? card[answers] : '');
  /** Only words can be typed; a picture is judged by eye. */
  const writes = $derived(typing && wanted.trim() !== '');
  const verdict = $derived(writes && revealed && typed.trim() ? compareTyped(typed, wanted) : null);
  /** The button to lead with: what the typed answer suggests, else "got it". */
  const lead = $derived<CardGrade>(verdict === null ? (writes ? 'again' : 'good') : ({ right: 'good', close: 'hard', different: 'again' } as const)[verdict]);
  const done = $derived(runSize - new Set(queue.map((c) => c.id)).size);
  const dateLocale = $derived(new Intl.RelativeTimeFormat(app.settings.uiLanguage, { numeric: 'auto' }));

  /** When the card would come back after each answer; nothing on its second round, which moves no date. */
  const next = $derived.by(() => {
    if (!card || free || missed.has(card.id)) return null;
    const saved = own.cards.find((c) => c.id === card.id);
    if (!saved) return null;
    const now = new Date();
    const text = (grade: CardGrade) => {
      const due = gradeCard([saved], saved.id, grade, now, app.settings.desiredRetention)[0]!.review!.due;
      const days = Math.max(1, Math.round((new Date(due).getTime() - now.getTime()) / 86_400_000));
      return days < 45 ? dateLocale.format(days, 'day') : dateLocale.format(Math.round(days / 30), 'month');
    };
    return { again: text('again'), hard: text('hard'), good: text('good') };
  });

  function answer(grade: CardGrade) {
    if (!card) return;
    if (!free) void gradeOwnCard(card.id, grade, app.settings.desiredRetention);
    if (grade === 'again') missed = new Set([...missed, card.id]);
    queue = afterAnswer(queue, grade !== 'again');
    revealed = false;
    typed = '';
    if (typing) void tick().then(() => field?.focus());
  }

  async function reveal(event?: Event) {
    event?.preventDefault();
    revealed = true;
    if (!typing) return;
    await tick();
    grades?.querySelector<HTMLElement>('.cf-btn-primary')?.focus();
  }

  function onKey(event: KeyboardEvent) {
    if (!card || event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement | null)?.closest('input, textarea, select, button, a')) return;
    const go = event.key === ' ' || event.key === 'Enter';
    if (!revealed && go) revealed = true;
    else if (revealed && event.key === '1') answer('again');
    else if (revealed && event.key === '2') answer('hard');
    else if (revealed && (event.key === '3' || go)) answer('good');
    else return;
    event.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="cf-exercise cf-cards cf-mycards-study">
  <p class="cf-mycards-back"><a href={back}>{deck ?? t('mycards.all')}</a></p>
  <h1 class="sr-only">{t('mycards.studyTitle')}</h1>

  {#if card}
    <div class="cf-cards-progress">
      <span class="cf-progress cf-progress-full" role="progressbar" aria-valuemin="0" aria-valuemax={runSize} aria-valuenow={done} aria-label={t('cards.progress', { done, total: runSize })}>
        <span style:width={(done / runSize) * 100 + '%'}></span>
      </span>
      <span class="cf-muted cf-small">{t('cards.progress', { done, total: runSize })}</span>
    </div>
    {#key card.id + ':' + queue.length}
      <button type="button" class="flashcard cf-cards-card" class:short={writes} class:revealed onclick={() => (revealed ? (revealed = false) : void reveal())} aria-live="polite">
        <span class="flashcard-face-label">{t(`flashcards.${revealed ? answers : shows}`)}</span>
        <span class="flashcard-copy"><CardFace {card} side={revealed ? answers : shows} /></span>
        {#if deck === undefined}<span class="cf-cards-from cf-muted cf-small">{card.deck}</span>{/if}
      </button>
      {#if card.voice && card.front.trim() && (revealed ? answers : shows) === 'front'}<p class="cf-cards-say"><SayButton text={sayAll(card.front)} lang={card.voice} big>{t('say.listen')}</SayButton></p>
      {:else if card.backVoice && card.back.trim() && (revealed ? answers : shows) === 'back'}<p class="cf-cards-say"><SayButton text={sayAll(card.back)} lang={card.backVoice} big>{t('say.listen')}</SayButton></p>{/if}
    {/key}
    {#if !revealed && writes}
      <form class="cf-mycards-type" onsubmit={reveal}>
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:this={field} bind:value={typed} type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" autofocus aria-label={t('drill.answer')} placeholder={t('drill.answer')} />
        <button type="submit" class="cf-btn cf-btn-primary">{typed.trim() ? t('drill.check') : t('flashcards.reveal')}</button>
      </form>
    {:else if !revealed}
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => (revealed = true)}>{t('flashcards.reveal')}</button></div>
    {:else}
      {#if verdict}<p class="cf-mycards-verdict" role="status">{t(`mycards.typed.${verdict}`)} <span class="cf-muted">{t('mycards.youWrote', { text: typed.trim() })}</span></p>{/if}
      <div class="cf-mycards-grades" bind:this={grades}>
        <button type="button" class="cf-btn {lead === 'again' ? 'cf-btn-primary' : 'cf-btn-secondary'}" onclick={() => answer('again')}>{t('mycards.again')}{#if next}<small>{next.again}</small>{/if}</button>
        <button type="button" class="cf-btn {lead === 'hard' ? 'cf-btn-primary' : 'cf-btn-secondary'}" onclick={() => answer('hard')}>{t('mycards.hard')}{#if next}<small>{next.hard}</small>{/if}</button>
        <button type="button" class="cf-btn {lead === 'good' ? 'cf-btn-primary' : 'cf-btn-secondary'}" onclick={() => answer('good')}>{t('mycards.good')}{#if next}<small>{next.good}</small>{/if}</button>
      </div>
    {/if}
    <div class="cf-mycards-how">
      <label class="check"><input type="checkbox" bind:checked={typing} onchange={keepPrefs} />{t('mycards.typeIt')}</label>
      <label class="check"><input type="checkbox" bind:checked={swapped} onchange={keepPrefs} />{t('mycards.swap')}</label>
    </div>
    <p class="cf-cards-keys cf-muted cf-small">{t('mycards.keys')}</p>
    {#if free}<p class="cf-muted cf-small">{t('mycards.freeRun')}</p>{/if}
  {:else}
    <div class="cf-mycards-done" role="status">
      <h2>{runSize > 0 ? t('mycards.doneTitle') : t('mycards.nothingToday')}</h2>
      {#if runSize > 0}<p>{t('cards.doneText', { first: runSize - missed.size, total: runSize })}</p>{/if}
      {#if missed.size > 0 && !free}<p class="cf-muted">{t('mycards.doneNext')}</p>{/if}
      <div class="cf-actions">
        <a class="cf-btn cf-btn-primary" href={back}>{t('mycards.finish')}</a>
        {#if mine.length > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => begin(mine, true)}>{t('mycards.goThrough')}</button>{/if}
      </div>
    </div>
  {/if}
</section>
