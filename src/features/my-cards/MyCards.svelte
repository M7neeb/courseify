<script lang="ts">
  // My cards: flashcards the learner writes, in named decks, with today's cards at the top.
  import { app, navigate } from '../../core/state.svelte.ts';
  import { deckList, todaysCards } from '../../core/ownCards.ts';
  import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import NewCard from '../../ui/cards/NewCard.svelte';
  import Deck from './Deck.svelte';
  import DeckDictation from './DeckDictation.svelte';
  import DeckTest from './DeckTest.svelte';
  import Learn from './Learn.svelte';
  import PictureCards from '../../ui/cards/PictureCards.svelte';
  import PasteCards from '../../ui/cards/PasteCards.svelte';
  import Study from './Study.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { deck, study = false, way, picture }: { deck?: string; study?: boolean; way?: 'learn' | 'test' | 'dictate'; picture?: string } = $props();

  let blocked = $state(false);
  void loadOwnCards().catch(() => (blocked = true));
  const decks = $derived(deckList(own.cards));
  const today = $derived(todaysCards(own.cards));
  const ready = $derived(today.due.length + today.fresh.length);
  const cardCount = (n: number) => t(n === 1 ? 'mycards.countOne' : 'mycards.count', { n });
</script>

{#if blocked}
  <p role="alert">{t('mycards.blocked')}</p>
{:else if !own.loaded}
  <p class="muted" role="status">{t('app.loading')}</p>
{:else if study}
  <Study {deck} />
{:else if picture}
  <section class="stack cf-mycards">
    <p class="cf-mycards-back"><a href="#/my-cards">{t('mycards.all')}</a></p>
    <h1>{t('covers.page')}</h1>
    <PictureCards photo={picture} deck={deck ?? ''} ondone={(to) => (to === undefined ? history.back() : navigate({ name: 'mycards', deck: to }))} />
  </section>
{:else if deck !== undefined && way === 'learn'}
  <Learn name={deck} />
{:else if deck !== undefined && way === 'dictate'}
  <DeckDictation name={deck} />
{:else if deck !== undefined && way === 'test'}
  <DeckTest name={deck} />
{:else if deck !== undefined}
  <Deck name={deck} />
{:else}
  <section class="stack cf-mycards">
    <div class="page-head">
      <div class="page-title-group">
        <h1>{t('mycards.title')}</h1>
        <p class="muted page-intro">{t('mycards.intro')}</p>
      </div>
    </div>

    {#if own.cards.length > 0}
      <div class="cf-mycards-today">
        <div>
          <h2>{t('mycards.today')}</h2>
          <p>{ready === 0 ? t('mycards.nothingToday') : t('mycards.todayCount', { due: today.due.length, fresh: today.fresh.length })}</p>
          {#if today.waiting > 0}<p class="muted small">{t('mycards.waiting', { n: today.waiting })}</p>{/if}
        </div>
        {#if ready > 0}<a class="cf-btn cf-btn-primary" href="#/my-cards/study">{t('mycards.start')}</a>{/if}
      </div>

      <section aria-labelledby="mycards-decks">
        <h2 id="mycards-decks">{t('mycards.decks')}</h2>
        <ul class="cf-mycards-decks">
          {#each decks as d (d.name)}
            <li>
              <a href="#/my-cards/deck/{encodeURIComponent(d.name)}" data-testid="own-deck">
                <span class="cf-mycards-name">{d.name}</span>
                <span class="muted small">{cardCount(d.total)}{#if d.ready > 0}, {t('mycards.readyToday', { n: d.ready })}{/if}</span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <section aria-labelledby="mycards-new">
      <h2 id="mycards-new">{t('mycards.new')}</h2>
      <NewCard />
    </section>
    <PasteCards />
    <PictureCards />
    {#if app.courses.length > 0}<p class="muted small">{t('mycards.fromCourse')}</p>{/if}
  </section>
{/if}
