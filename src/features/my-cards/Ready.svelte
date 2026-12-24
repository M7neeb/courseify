<script lang="ts">
  // The decks that come with the app: the shelf, and one of them with all its cards before it is taken.
  import { addReadyDeck, own } from '../../core/ownCardsStore.svelte.ts';
  import { readyDeck, type ReadyCards } from '../../core/readyDecks.ts';
  import { READY, type ReadyInfo } from '../../core/readyIndex.ts';
  import { app, navigate, showToast, stillHere } from '../../core/state.svelte.ts';
  import CourseArt from '../../ui/courses/CourseArt.svelte';
  import SayButton from '../../ui/SayButton.svelte';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id: string } = $props();

  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  const info = $derived(READY.find((r) => r.id === id));
  const deck = $derived<ReadyCards | null>(readyDeck(id));
  /** "in-Deutsch": only the decks of one subject. */
  const only = $derived(id.startsWith('in-') ? id.slice(3) : '');
  const subjects = $derived([...new Set(READY.map((r) => r.subject))].filter((s) => !only || s === only));
  const shelf = $derived(id === '' || subjects.length > 0 && only !== '');
  /** Under either name: the language of the app can have changed since. */
  const mine = (r: ReadyInfo) => own.cards.find((c) => c.deck === r.de || c.deck === r.en)?.deck;
  const title = (r: ReadyInfo) => r[lang].replace(/^[^:]+: /, '');
  let taking = $state(false);

  async function take(r: ReadyInfo, cards: ReadyCards) {
    if (taking) return;
    taking = true;
    const here = stillHere();
    try {
      const added = await addReadyDeck(cards, r[lang]);
      if (here()) navigate({ name: 'mycards', deck: r[lang] });
      showToast(t('ready.taken', { n: added }));
    } finally {
      taking = false;
    }
  }
</script>

<section class="stack cf-mycards">
  {#if shelf}
    <p class="cf-mycards-back">{#if only}<a href="#/my-cards/ready">{t('ready.all')}</a>{:else}<a href="#/my-cards">{t('mycards.all')}</a>{/if}</p>
    <div class="page-head"><div class="page-title-group">
      <h1>{t('ready.title')}</h1>
      <p class="muted page-intro">{t('ready.intro')}</p>
    </div></div>
    {#each subjects as subject (subject)}
      {@const list = READY.filter((r) => r.subject === subject)}
      <section aria-labelledby="ready-{subject}">
        <h2 id="ready-{subject}">{list[0]![lang].split(':')[0]}</h2>
        <ul class="cf-mycards-decks">
          {#each list as r (r.id)}
            <li>
              <a href="#/my-cards/ready/{r.id}" style={subjectColor(r.subject)}>
                <CourseArt course={{ id: `ready-${r.id}`, title: r.de, subject: r.subject }} />
                <span class="cf-deck-about">
                  <span class="cf-mycards-name">{title(r)}</span>
                  <span class="muted small">{r.about[lang]}</span>
                  <span class="muted small">{t('mycards.count', { n: r.n })}{#if mine(r)}, <strong>{t('ready.yours')}</strong>{/if}</span>
                </span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {:else}
    <p class="cf-mycards-back"><a href="#/my-cards/ready">{t('ready.all')}</a></p>
    {#if !info || !deck}
      <h1>{t('ready.gone')}</h1>
    {:else}
      {@const has = mine(info)}
      <div class="page-head cf-subject-head" style={subjectColor(info.subject)}>
        <div class="page-title-group">
          <h1>{info[lang]}</h1>
          <p class="muted page-intro">{info.about[lang]} {t('mycards.count', { n: info.n })}.</p>
        </div>
        <CourseArt course={{ id: `ready-${info.id}`, title: info.de, subject: info.subject }} />
      </div>
      <div class="cf-actions">
        {#if has !== undefined}<a class="cf-btn cf-btn-primary" href="#/my-cards/deck/{encodeURIComponent(has)}">{t('ready.open')}</a><span class="muted">{t('ready.yours')}</span>
        {:else}<button type="button" class="cf-btn cf-btn-primary" disabled={taking} onclick={() => take(info, deck)}>{t('ready.take')}</button>{/if}
      </div>
      {#if deck.oneWay}<p class="muted">{t('ready.oneWay')}</p>{/if}
      <ul class="cf-ready-cards" class:explains={deck.oneWay}>
        {#each deck.cards as c (c.front)}
          <li><span lang={deck.voice?.slice(0, 2) ?? 'de'}>{c.front}</span><span lang="de">{c.back}</span>{#if deck.voice}<SayButton text={c.front} lang={deck.voice} />{/if}</li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>
