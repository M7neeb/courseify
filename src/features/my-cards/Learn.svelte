<script lang="ts">
  // Learn until it sticks: each card is picked, then written, then written the other way round.
  import { tick, untrack } from 'svelte';
  import { canTurn } from '../../core/cardPictures.ts';
  import { answered, learnProgress, nextCard, outcomeOf, questionFor, specialLetters, startLearn, type Outcome } from '../../core/deckLearn.ts';
  import { renderMarkdown } from '../../core/markdown.ts';
  import { cardMarkdown, type OwnCard } from '../../core/ownCards.ts';
  import { gradeOwnCard, own } from '../../core/ownCardsStore.svelte.ts';
  import { sayAll } from '../../core/say.ts';
  import { isCardDue } from '../../core/srs.ts';
  import { app } from '../../core/state.svelte.ts';
  import SayButton from '../../ui/SayButton.svelte';
  import { playCelebrate, playCorrect, playWrong } from '../../ui/sound.ts';
  import { t } from '../../i18n/i18n.ts';
  import CardFace from '../../ui/cards/CardFace.svelte';
  import AnswerField from './AnswerField.svelte';
  import LetterCheck from './LetterCheck.svelte';
  import { keepRun, openRun } from '../../ui/cards/runs.ts';

  let { name }: { name: string } = $props();

  const cards = $derived(own.cards.filter((c) => c.deck === name));
  const byId = $derived(new Map(cards.map((c) => [c.id, c])));
  let learn = $state.raw(untrack(() => openRun(name, cards.map((c) => c.id)) ?? startLearn(cards.map((c) => c.id), true)));
  const progress = $derived(learnProgress(learn));

  const turn = $derived(nextCard(learn));
  const card = $derived(turn ? byId.get(turn.id) : undefined);
  /** Drawn once for each turn, so that the choices keep their places. */
  const question = $derived.by(() => {
    const [c, step, both] = [card, turn?.step ?? 0, learn.both];
    return c ? untrack(() => questionFor(c, step, both, cards)) : null;
  });
  const asked = $derived(card && question ? card[question.shows] : '');
  const wanted = $derived(card && question ? card[question.shows === 'front' ? 'back' : 'front'] : '');
  const special = $derived(specialLetters(cards.flatMap((c) => [c.front, c.back])));
  const voiceOf = (c: OwnCard, side: 'front' | 'back') => (side === 'front' ? c.voice : c.backVoice);

  let given = $state('');
  let outcome = $state<Outcome | null>(null);
  let shown = $state(false);
  let go = $state<HTMLButtonElement>();
  let timer = 0;
  $effect(() => () => clearTimeout(timer));

  async function settle(result: Outcome) {
    if (outcome) return;
    outcome = result;
    if (app.settings.sounds) (result === 'wrong' ? playWrong : playCorrect)();
    // Right goes on by itself; the rest is worth a look.
    if (result === 'right' && question?.how !== 'self') timer = window.setTimeout(() => next(), 900);
    await tick();
    go?.focus({ preventScroll: true });
  }
  function next(as: Outcome = outcome ?? 'wrong') {
    clearTimeout(timer);
    if (!turn || !card) return;
    // Held on to: with the answer in, `card` is already the next one.
    const c = card;
    const before = learn.done.length;
    learn = answered(learn, c.id, as);
    const finished = learn.done.length > before ? learn.done.at(-1) : undefined;
    // What was learned tonight counts for the daily cards too, where the card was due or new.
    if (finished && (!c.review || isCardDue(c.review))) void gradeOwnCard(c.id, finished.slips > 1 ? 'again' : finished.slips === 1 ? 'hard' : 'good', app.settings.desiredRetention);
    const over = learn.active.length === 0;
    keepRun(name, over ? null : learn);
    if (over && app.settings.sounds) playCelebrate();
    given = '';
    outcome = null;
    shown = false;
  }
  function again(ids: string[], only = false) {
    learn = startLearn(ids, learn.both, only);
    keepRun(name, learn);
  }
  function setBoth(both: boolean) {
    learn = { ...learn, both };
    keepRun(name, learn);
  }

  const hard = $derived([...learn.done].filter((d) => d.slips > 0).sort((a, b) => b.slips - a.slips).flatMap((d) => (byId.has(d.id) ? [{ ...d, card: byId.get(d.id)! }] : [])));

  function onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest('input, select, a')) return;
    const n = Number(e.key);
    if (question?.how === 'pick' && !outcome && n >= 1 && n <= question.options!.length) pick(question.options![n - 1]!);
  }
  const pick = (option: string) => {
    if (outcome) return;
    given = option;
    void settle(option === wanted ? 'right' : 'wrong');
  };
</script>

<svelte:window onkeydown={onKey} />

<section class="cf-exercise cf-mycards-study cf-deck-learn">
  <p class="cf-mycards-back"><a href="#/my-cards/deck/{encodeURIComponent(name)}">{name}</a></p>
  <h1 class="sr-only">{t('deck.learn')}</h1>

  {#if card && question}
    <div class="cf-cards-progress">
      <span class="cf-progress cf-progress-full" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress.share * 100)} aria-label={t('deck.sticks', { done: progress.done, total: progress.total })}><span style:width={progress.share * 100 + '%'}></span></span>
      <span class="cf-muted cf-small">{t('deck.sticks', { done: progress.done, total: progress.total })}</span>
    </div>
    {#key learn.turn}
      <div class="cf-word">
        <p class="cf-word-kind">{t(card.covers ? 'covers.ask' : question.how === 'pick' ? 'deck.pick' : question.how === 'type' ? 'deck.write' : 'deck.recall')}</p>
        {#key card.id}<div class="cf-word-asked"><CardFace card={outcome && card.covers ? { ...card, back: '' } : card} side={outcome && card.covers ? 'back' : question.shows} /></div>{/key}
        {#if asked.trim() && voiceOf(card, question.shows)}<SayButton text={sayAll(asked)} lang={voiceOf(card, question.shows)!} />{/if}
      </div>

      {#if question.how === 'pick'}
        <div class="cf-word-options">
          {#each question.options! as option, i (i)}
            <button type="button" class:right={outcome && option === wanted} class:wrong={outcome === 'wrong' && option === given} disabled={outcome !== null} onclick={() => pick(option)}><span class="cf-word-n" aria-hidden="true">{i + 1}</span><span class="prose" dir="auto">{@html renderMarkdown(cardMarkdown(option))}</span></button>
          {/each}
        </div>
      {:else if question.how === 'type'}
        {#if !outcome}
          <form onsubmit={(e) => { e.preventDefault(); void settle(outcomeOf(given, wanted)); }}>
            <AnswerField bind:value={given} {special} label={t('drill.answer')} autofocus />
            <button type="submit" class="cf-btn cf-btn-primary cf-word-go">{given.trim() ? t('drill.check') : t('deck.dontKnow')}</button>
          </form>
        {/if}
      {:else if !shown}
        <button type="button" class="cf-btn cf-btn-primary cf-word-go" onclick={() => (shown = true)}>{t('flashcards.reveal')}</button>
      {:else}
        <div class="cf-word-back"><CardFace {card} side={question.shows === 'front' ? 'back' : 'front'} /></div>
        <div class="cf-word-self"><button type="button" class="cf-btn cf-btn-secondary" onclick={() => next('wrong')}>{t('mycards.again')}</button><button type="button" class="cf-btn cf-btn-primary" onclick={() => next('right')}>{t('mycards.good')}</button></div>
      {/if}

      {#if outcome}
        <div class="cf-word-verdict {outcome}" role="status">
          <strong>{t(`deck.${outcome}`)}</strong>
          {#if question.how === 'type'}
            <p class="cf-word-answer"><LetterCheck {given} {wanted} /></p>
            {#if given.trim() && outcome !== 'right'}<p class="cf-muted">{t('mycards.youWrote', { text: given.trim() })}</p>{/if}
          {/if}
          {#if wanted.trim() && voiceOf(card, question.shows === 'front' ? 'back' : 'front')}<SayButton text={sayAll(wanted)} lang={voiceOf(card, question.shows === 'front' ? 'back' : 'front')!}>{t('say.listen')}</SayButton>{/if}
        </div>
        <div class="cf-word-after">
          <button type="button" class="cf-btn cf-btn-primary" bind:this={go} onclick={() => next()}>{t('deck.next')}</button>
          {#if question.how === 'type' && outcome !== 'right' && given.trim()}<button type="button" class="cf-btn cf-btn-ghost" onclick={() => next('right')}>{t('deck.counts')}</button>{/if}
        </div>
      {/if}
    {/key}
  {#if cards.some(canTurn)}<label class="check cf-word-both"><input type="checkbox" checked={learn.both} onchange={(e) => setBoth(e.currentTarget.checked)} />{t('deck.both')}</label>{/if}
  {:else}
    <div class="cf-mycards-done" role="status">
      <h2>{cards.length === 0 ? t('deck.empty') : t('deck.allStick', { n: learn.done.length })}</h2>
      {#if hard.length > 0}
        <p>{t('deck.hardest')}</p>
        <ul class="cf-word-list">{#each hard.slice(0, 8) as h (h.id)}<li><span dir="auto">{h.card.front || t('card.picture')}</span><strong dir="auto">{h.card.back || t('card.picture')}</strong></li>{/each}</ul>
      {/if}
      <div class="cf-actions">
        {#if cards.length > 0}<a class="cf-btn cf-btn-primary" href="#/my-cards/test/{encodeURIComponent(name)}">{t('deck.testNow')}</a>{/if}
        {#if hard.length > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => again(hard.map((h) => h.id), true)}>{t('deck.hardAgain')}</button>{/if}
        {#if cards.length > 0}<button type="button" class="cf-btn cf-btn-ghost" onclick={() => again(cards.map((c) => c.id))}>{t('deck.fromStart')}</button>{/if}
      </div>
    </div>
  {/if}
</section>
