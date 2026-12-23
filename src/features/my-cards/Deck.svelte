<script lang="ts">
  // One deck: its cards with their next date, and everything that can be done to them.
  import { app, navigate, showToast } from '../../core/state.svelte.ts';
  import { cardMarkdown, cardsToText, deckList, editCard, renameDeck, todaysCards, type OwnCard } from '../../core/ownCards.ts';
  import { bringBack, changeOwnCards, deleteOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { dayKey } from '../../core/activity.ts';
  import { downloadFile } from '../../core/download.ts';
  import { renderMarkdown } from '../../core/markdown.ts';
  import { isCardDue } from '../../core/srs.ts';
  import NewCard from '../../ui/cards/NewCard.svelte';
  import PasteCards from './PasteCards.svelte';
  import RowButton from '../../ui/RowButton.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { name }: { name: string } = $props();

  // Newest first, so a card just added is in view.
  const cards = $derived(own.cards.filter((c) => c.deck === name).reverse());
  const today = $derived(todaysCards(own.cards, new Date(), name));
  const ready = $derived(today.due.length + today.fresh.length);
  /** Its part of the day, the same number as in the list of decks. */
  const share = $derived(deckList(own.cards).find((d) => d.name === name)?.ready ?? 0);

  let query = $state('');
  const shown = $derived.by(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return cards.filter((c) => words.every((w) => `${c.front}\n${c.back}`.toLocaleLowerCase().includes(w)));
  });

  let editing = $state<{ id: string; front: string; back: string; deck: string } | null>(null);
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
    if (!e || !e.front.trim() || !e.back.trim()) return;
    const text = { front: e.front, back: e.back, deck: e.deck.trim() || name };
    await changeOwnCards((all) => editCard(all, e.id, text));
    editing = null;
    if (!own.cards.some((c) => c.deck === name)) navigate({ name: 'mycards', deck: text.deck });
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

<section class="stack cf-mycards">
  <p class="cf-mycards-back"><a href="#/my-cards">{t('mycards.all')}</a></p>
  {#if renaming === null}
    <div class="page-head">
      <div class="page-title-group">
        <h1>{name}</h1>
        <p class="muted page-intro">{t(cards.length === 1 ? 'mycards.countOne' : 'mycards.count', { n: cards.length })}{#if share > 0}, {t('mycards.readyToday', { n: share })}{/if}</p>
      </div>
    </div>
  {:else}
    <form class="cf-mycards-rename" onsubmit={saveName}>
      <label class="cf-field"><span>{t('mycards.deckName')}</span><input type="text" maxlength="80" bind:value={renaming} /></label>
      <button type="submit" class="cf-btn cf-btn-primary" disabled={!renaming.trim()}>{t('common.save')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => (renaming = null)}>{t('common.cancel')}</button>
    </form>
  {/if}

  {#if cards.length > 0}
    <div class="cf-actions">
      <a class="cf-btn {ready > 0 ? 'cf-btn-primary' : 'cf-btn-secondary'}" href="#/my-cards/study/{encodeURIComponent(name)}">{t(ready > 0 ? 'mycards.start' : 'mycards.goThrough')}</a>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => (renaming = name)}>{t('mycards.rename')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={download}>{t('mycards.download')}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={removeDeck}>{t('mycards.deleteDeck')}</button>
    </div>
  {/if}

  <section aria-labelledby="deck-new">
    <h2 id="deck-new">{t('mycards.new')}</h2>
    <NewCard deck={name} fixedDeck />
  </section>
  <PasteCards deck={name} fixedDeck />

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
        {#each shown as card (card.id)}
          <li data-testid="own-card">
            {#if editing?.id === card.id}
              <form class="cf-newcard" onsubmit={saveEdit}>
                <label class="cf-field"><span>{t('flashcards.front')}</span><textarea rows="2" bind:value={editing.front}></textarea></label>
                <label class="cf-field"><span>{t('flashcards.back')}</span><textarea rows="2" bind:value={editing.back}></textarea></label>
                <label class="cf-field"><span>{t('mycards.deck')}</span><input type="text" maxlength="80" bind:value={editing.deck} /></label>
                <div class="cf-actions">
                  <button type="submit" class="cf-btn cf-btn-primary" disabled={!editing.front.trim() || !editing.back.trim()}>{t('common.save')}</button>
                  <button type="button" class="cf-btn cf-btn-ghost" onclick={() => (editing = null)}>{t('common.cancel')}</button>
                </div>
              </form>
            {:else}
              <div class="prose cf-mycards-front" dir="auto">{@html renderMarkdown(cardMarkdown(card.front))}</div>
              <div class="prose" dir="auto">{@html renderMarkdown(cardMarkdown(card.back))}</div>
              <div class="cf-mycards-foot">
                <span class="muted small">{when(card)}</span>
                <span>
                  <RowButton icon="edit" label={t('mycards.editLabel', { card: card.front })} onclick={() => (editing = { id: card.id, front: card.front, back: card.back, deck: card.deck })} />
                  <RowButton icon="trash" label={t('mycards.deleteLabel', { card: card.front })} onclick={() => remove(card)} />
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
