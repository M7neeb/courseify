<script lang="ts">
  // My cards: flashcards the learner writes, in named decks, with today's cards at the top.
  import { app, navigate } from '../../core/state.svelte.ts';
  import { deckList, todaysCards } from '../../core/ownCards.ts';
  import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { READY } from '../../core/readyIndex.ts';
  import AddCards from '../../ui/cards/AddCards.svelte';
  import DeckLevels from '../../ui/cards/DeckLevels.svelte';
  import CourseArt from '../../ui/courses/CourseArt.svelte';
  import { deckArt, subjectColor, subjectOfDeck } from '../../ui/subjects/color.svelte.ts';
  import Deck from './Deck.svelte';
  import DeckDictation from './DeckDictation.svelte';
  import DeckTest from './DeckTest.svelte';
  import Learn from './Learn.svelte';
  import PictureCards from '../../ui/cards/PictureCards.svelte';
  import Study from './Study.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { add, ready, deck, study = false, way, picture }: { add?: 'one' | 'many' | 'picture'; ready?: string; deck?: string; study?: boolean; way?: 'learn' | 'test' | 'dictate'; picture?: string } = $props();

  let blocked = $state(false);
  void loadOwnCards().catch(() => (blocked = true));
  const decks = $derived(deckList(own.cards));
  const today = $derived(todaysCards(own.cards));
  const waiting = $derived(today.due.length + today.fresh.length);
  /** An address for new cards leads down to the form, past the decks. */
  const arrive = (node: HTMLElement) => {
    if (add) requestAnimationFrame(() => {
      node.scrollIntoView({ block: 'start' });
      node.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    });
  };
  const cardCount = (n: number) => t(n === 1 ? 'mycards.countOne' : 'mycards.count', { n });
</script>

{#if blocked}
  <p role="alert">{t('mycards.blocked')}</p>
{:else if !own.loaded}
  <p class="muted" role="status">{t('app.loading')}</p>
{:else if ready !== undefined}
  {#await import('./Ready.svelte') then { default: Ready }}<Ready id={ready} />{/await}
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
          <p>{waiting === 0 ? t('mycards.nothingToday') : t('mycards.todayCount', { due: today.due.length, fresh: today.fresh.length })}</p>
          {#if today.waiting > 0}<p class="muted small">{t('mycards.waiting', { n: today.waiting })}</p>{/if}
        </div>
        {#if waiting > 0}<a class="cf-btn cf-btn-primary" href="#/my-cards/study">{t('mycards.start')}</a>{/if}
      </div>

      <section aria-labelledby="mycards-decks">
        <h2 id="mycards-decks">{t('mycards.decks')}</h2>
        <ul class="cf-mycards-decks">
          {#each decks as d (d.name)}
            <li>
              <a href="#/my-cards/deck/{encodeURIComponent(d.name)}" data-testid="own-deck" style={subjectColor(subjectOfDeck(d.name))}>
                <CourseArt course={deckArt(d.name)} />
                <span class="cf-deck-about">
                  <span class="cf-mycards-name">{d.name}</span>
                  <span class="muted small">{cardCount(d.total)}{#if d.ready > 0}, {t('mycards.readyToday', { n: d.ready })}{/if}</span>
                  <DeckLevels cards={own.cards.filter((c) => c.deck === d.name)} />
                </span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <section aria-labelledby="mycards-ready">
      <h2 id="mycards-ready">{t('ready.title')}</h2>
      <p>{t('ready.about', { n: READY.length })}</p>
      <p><a class="cf-btn cf-btn-secondary" href="#/my-cards/ready">{t('ready.see')}</a></p>
    </section>

    <section class="cf-mycards-new" aria-labelledby="mycards-new" {@attach arrive}>
      <h2 id="mycards-new" tabindex="-1">{t('mycards.newCards')}</h2>
      <AddCards start={add} />
    </section>
    {#if app.courses.length > 0}<p class="muted small">{t('mycards.fromCourse')}</p>{/if}
  </section>
{/if}
