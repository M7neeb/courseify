<script lang="ts">
  // One deck: its cards with their next date, and everything that can be done to them.
  import { app, navigate, showToast, stillHere } from '../../core/state.svelte.ts';
  import { boxesOf, coverGroup, isWhole } from '../../core/cardPictures.ts';
  import CardFace from '../../ui/cards/CardFace.svelte';
  import PictureCards from '../../ui/cards/PictureCards.svelte';
  import PictureField from '../../ui/cards/PictureField.svelte';
  import Picture from '../../ui/photos/Picture.svelte';
  import { cardsToText, deckList, editCard, renameDeck, setVoices, todaysCards, type OwnCard } from '../../core/ownCards.ts';
  import { bringBack, changeOwnCards, deleteOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { dayKey } from '../../core/activity.ts';
  import { downloadFile } from '../../core/download.ts';
  import { isCardDue } from '../../core/srs.ts';
  import { learnProgress } from '../../core/deckLearn.ts';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { openRun } from '../../ui/cards/runs.ts';
  import AddCards from '../../ui/cards/AddCards.svelte';
  import DeckLevels from '../../ui/cards/DeckLevels.svelte';
  import CourseArt from '../../ui/courses/CourseArt.svelte';
  import { deckArt, subjectColor, subjectOfDeck } from '../../ui/subjects/color.svelte.ts';
  import RowButton from '../../ui/RowButton.svelte';
  import { canSpeak } from '../../ui/voice.svelte.ts';
  import { canDictate, spokenSide, VOICES, voiceName } from './voices.ts';
  import { t } from '../../i18n/i18n.ts';

  let { name }: { name: string } = $props();

  // Newest first, so a card just added is in view.
  const cards = $derived(own.cards.filter((c) => c.deck === name).reverse());
  const today = $derived(todaysCards(own.cards, new Date(), name));
  const ready = $derived(today.due.length + today.fresh.length);
  /** Its part of the day, the same number as in the list of decks. */
  const share = $derived(deckList(own.cards).find((d) => d.name === name)?.ready ?? 0);

  /** A run through "learn until it sticks" that is not finished. */
  const learning = $derived.by(() => {
    const l = openRun(name, cards.map((c) => c.id));
    return l && l.active.length > 0 ? learnProgress(l) : null;
  });

  const speak = (front: string, back: string) => void changeOwnCards((all) => setVoices(all, name, front, back));
  /** Something in the deck can be said and written down. */
  const heard = $derived(canSpeak() && cards.some((c) => canDictate(c[spokenSide(cards) ?? 'front'])));

  let query = $state('');
  const shown = $derived.by(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return cards.filter((c) => words.every((w) => `${c.front}\n${c.back}`.toLocaleLowerCase().includes(w)));
  });

  /** The cards of one covered picture stand together, where the newest of them is. */
  const rows = $derived.by(() => {
    const seen = new Set<string>();
    return shown.flatMap((card): { key: string; card: OwnCard; group?: OwnCard[] }[] => {
      if (!card.covers || !card.picture) return [{ key: card.id, card }];
      if (seen.has(card.picture)) return [];
      seen.add(card.picture);
      return [{ key: card.picture, card, group: coverGroup(own.cards, card.picture, name) }];
    });
  });
  /** The picture whose spots are being changed. */
  let covering = $state('');

  let editing = $state<{ id: string; front: string; back: string; deck: string; picture?: string; backPicture?: string } | null>(null);
  let busy = $state(false);
  let backBusy = $state(false);
  let renaming = $state<string | null>(null);

  const link = (deck: string) => `#/my-cards/deck/${encodeURIComponent(deck)}`;

  function when(card: OwnCard): string {
    if (!card.review) return t('mycards.unseen');
    if (isCardDue(card.review)) return t('mycards.dueNow');
    const due = new Date(card.review.due);
    if (dayKey(due) === dayKey(new Date(Date.now() + 86_400_000))) return t('mycards.dueTomorrow');
    return t('mycards.dueOn', { date: new Intl.DateTimeFormat(app.settings.uiLanguage, { dateStyle: 'medium' }).format(due) });
  }

  async function saveEdit(event: SubmitEvent) {
    event.preventDefault();
    const e = editing;
    if (!e || !isWhole(e)) return;
    const text = { front: e.front, back: e.back, picture: e.picture, backPicture: e.backPicture, deck: e.deck.trim() || name };
    const here = stillHere();
    await changeOwnCards((all) => editCard(all, e.id, text));
    editing = null;
    if (here() && !own.cards.some((c) => c.deck === name)) navigate({ name: 'mycards', deck: text.deck });
  }

  async function saveName(event: SubmitEvent) {
    event.preventDefault();
    const to = renaming?.trim();
    if (!to) return;
    renaming = null;
    await changeOwnCards((all) => renameDeck(all, name, to));
    location.replace(link(to));
  }

  async function remove(card: OwnCard) {
    const copy = $state.snapshot(card) as OwnCard;
    await deleteOwnCards([card.id]);
    showToast(t('mycards.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBack([copy]) });
  }

  async function removeGroup(group: readonly OwnCard[]) {
    const copies = $state.snapshot(group) as OwnCard[];
    await deleteOwnCards(copies.map((c) => c.id));
    showToast(t('covers.gone'), { actionLabel: t('common.undo'), onAction: () => void bringBack(copies) });
  }

  async function removeDeck() {
    if (!confirm(t('mycards.deleteDeckConfirm', { deck: name, n: cards.length }))) return;
    const copies = $state.snapshot(cards) as OwnCard[];
    const deck = name;
    // Leave first: once the delete is through, the learner may already be on another page.
    navigate({ name: 'mycards' });
    await deleteOwnCards(copies.map((c) => c.id));
    showToast(t('mycards.deckDeleted', { deck }), { actionLabel: t('common.undo'), onAction: () => void bringBack(copies) });
  }

  function download() {
    const file = name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'cards';
    downloadFile(`${file}.txt`, cardsToText([...cards].reverse()), 'text/plain;charset=utf-8');
  }
</script>

{#snippet voices(now: string | undefined)}
  <option value="">{t('deck.voiceNone')}</option>
  {#each now && !VOICES.includes(now) ? [now, ...VOICES] : VOICES as code (code)}<option value={code}>{voiceName(code)}</option>{/each}
{/snippet}

<section class="stack cf-mycards">
  <p class="cf-mycards-back"><a href="#/my-cards">{t('mycards.all')}</a></p>
  {#if renaming === null}
    <div class="page-head cf-subject-head" style={subjectColor(subjectOfDeck(name))}>
      <div class="page-title-group">
        <h1>{name}</h1>
        <p class="muted page-intro">{t(cards.length === 1 ? 'mycards.countOne' : 'mycards.count', { n: cards.length })}{#if share > 0}, {t('mycards.readyToday', { n: share })}{/if}</p>
        <DeckLevels {cards} words />
      </div>
      <CourseArt course={deckArt(name)} />
    </div>
  {:else}
    <form class="cf-mycards-rename" onsubmit={saveName}>
      <label class="cf-field"><span>{t('mycards.deckName')}</span><input type="text" maxlength="80" bind:value={renaming} /></label>
      <button type="submit" class="cf-btn cf-btn-primary" disabled={!renaming.trim()}>{t('common.save')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => (renaming = null)}>{t('common.cancel')}</button>
    </form>
  {/if}

  {#if cards.length > 0}
    <ul class="cf-deck-ways">
      <li><a href="#/my-cards/study/{encodeURIComponent(name)}"><NavIcon name="cards" size={24} /><span><strong>{t(ready > 0 ? 'mycards.start' : 'mycards.goThrough')}</strong><span>{t('deck.dailyAbout')}</span></span></a></li>
      <li><a href="#/my-cards/learn/{encodeURIComponent(name)}"><NavIcon name="review" size={24} /><span><strong>{t('deck.learn')}</strong><span>{learning ? t('deck.learnGoOn', { done: learning.done, total: learning.total }) : t('deck.learnAbout')}</span></span></a></li>
      <li><a href="#/my-cards/test/{encodeURIComponent(name)}"><NavIcon name="tests" size={24} /><span><strong>{t('deck.test')}</strong><span>{t('deck.testAbout')}</span></span></a></li>
      {#if heard}<li><a href="#/my-cards/dictate/{encodeURIComponent(name)}"><NavIcon name="volume" size={24} /><span><strong>{t('dictation.title')}</strong><span>{t('dictation.deckAbout')}</span></span></a></li>{/if}
    </ul>
  {/if}

  {#if cards.length === 0}
    <section aria-labelledby="deck-new">
      <h2 id="deck-new">{t('mycards.newCards')}</h2>
      <AddCards deck={name} fixedDeck />
    </section>
  {:else}
    <details class="cf-mycards-paste cf-deck-add"><summary>{t('mycards.newCards')}</summary><AddCards deck={name} fixedDeck /></details>
  {/if}
  {#if cards.length > 0}
    <details class="cf-mycards-paste">
      <summary>{t('deck.more')}</summary>
      <div class="cf-deck-voices">
        <label class="cf-field"><span>{t('deck.voiceFront')}</span><select value={cards[0]!.voice ?? ''} onchange={(e) => speak(e.currentTarget.value, cards[0]!.backVoice ?? '')}>{@render voices(cards[0]!.voice)}</select></label>
        <label class="cf-field"><span>{t('deck.voiceBack')}</span><select value={cards[0]!.backVoice ?? ''} onchange={(e) => speak(cards[0]!.voice ?? '', e.currentTarget.value)}>{@render voices(cards[0]!.backVoice)}</select></label>
      </div>
      <div class="cf-actions">
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => (renaming = name)}>{t('mycards.rename')}</button>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={download}>{t('mycards.download')}</button>
        <button type="button" class="cf-btn cf-btn-ghost" onclick={removeDeck}>{t('mycards.deleteDeck')}</button>
      </div>
    </details>
  {/if}

  {#if cards.length > 0}
    <section aria-labelledby="deck-cards">
      <h2 id="deck-cards">{t('mycards.cards')}</h2>
      {#if cards.length > 8}
        <label class="library-search cf-mycards-search">
          <span class="sr-only">{t('mycards.search')}</span>
          <input type="search" bind:value={query} placeholder={t('mycards.search')} />
        </label>
      {/if}
      <ul class="cf-mycards-list">
        {#each rows as { key, card, group } (key)}
          <li data-testid="own-card" class:wide={covering === key}>
            {#if group && covering === key}
              <PictureCards deck={name} fixedDeck photo={key} ondone={() => (covering = '')} />
            {:else if group}
              {#if card.front}<p class="cf-mycards-front">{card.front}</p>{/if}
              <Picture id={key} covers={{ areas: boxesOf(group), at: 0 }} all />
              <div class="cf-mycards-foot">
                <span class="muted small">{t(group.length === 1 ? 'covers.countOne' : 'covers.count', { n: group.length })}</span>
                <span>
                  <RowButton icon="edit" label={t('covers.edit')} onclick={() => (covering = key)} />
                  <RowButton icon="trash" label={t('covers.deleteAll')} onclick={() => removeGroup(group)} />
                </span>
              </div>
            {:else if editing?.id === card.id}
              <form class="cf-newcard" onsubmit={saveEdit}>
                <div class="cf-side"><label class="cf-field"><span>{t('flashcards.front')}</span><textarea rows="2" bind:value={editing.front}></textarea></label>
                <PictureField bind:id={editing.picture} bind:busy label={t('flashcards.front')} /></div>
                <div class="cf-side"><label class="cf-field"><span>{t('flashcards.back')}</span><textarea rows="2" bind:value={editing.back}></textarea></label>
                <PictureField bind:id={editing.backPicture} bind:busy={backBusy} label={t('flashcards.back')} /></div>
                <label class="cf-field"><span>{t('mycards.deck')}</span><input type="text" maxlength="80" bind:value={editing.deck} /></label>
                <div class="cf-actions">
                  <button type="submit" class="cf-btn cf-btn-primary" disabled={!isWhole(editing) || busy || backBusy}>{t('common.save')}</button>
                  <button type="button" class="cf-btn cf-btn-ghost" onclick={() => (editing = null)}>{t('common.cancel')}</button>
                </div>
              </form>
            {:else}
              <div class="cf-mycards-front"><CardFace {card} side="front" /></div>
              <div><CardFace {card} side="back" /></div>
              <div class="cf-mycards-foot">
                <span class="muted small">{when(card)}</span>
                <span>
                  <RowButton icon="edit" label={t('mycards.editLabel', { card: card.front || t('card.picture') })} onclick={() => (editing = { id: card.id, front: card.front, back: card.back, deck: card.deck, picture: card.picture, backPicture: card.backPicture })} />
                  <RowButton icon="trash" label={t('mycards.deleteLabel', { card: card.front || t('card.picture') })} onclick={() => remove(card)} />
                </span>
              </div>
            {/if}
          </li>
        {:else}
          <li class="muted" role="status">{t('mynotes.none')}</li>
        {/each}
      </ul>
    </section>
  {/if}
</section>
