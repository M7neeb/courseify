<script lang="ts">
  // Many cards at once from pasted "front - back" lines, the same formats the course import reads.
  import { addOwnCards } from '../../core/ownCardsStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { parseTermList } from '../../core/termList.ts';
  import { t } from '../../i18n/i18n.ts';

  let { deck: start = '', fixedDeck = false, label = t('mycards.paste'), bare = false }: { deck?: string; fixedDeck?: boolean; label?: string; /** Without the fold around it. */ bare?: boolean } = $props();

  let open = $state(false);
  let text = $state('');
  // svelte-ignore state_referenced_locally
  let deck = $state(start);
  const list = $derived(parseTermList(text));

  async function add() {
    const name = deck.trim() || t('mycards.defaultDeck');
    const { added, repeats } = await addOwnCards(list.terms.map((x) => ({ front: x.term, back: x.meaning })), name);
    showToast(t(added === 1 ? 'mycards.addedOne' : 'mycards.addedMany', { n: added, deck: name }) + (repeats > 0 ? ' ' + t('mycards.repeats', { n: repeats }) : ''));
    text = '';
    open = false;
  }
</script>

{#snippet form()}
  <div class="cf-newcard">
    <label class="cf-field">
      <span>{t('mycards.pasteLabel')}</span>
      <textarea rows="6" bind:value={text} placeholder={t('mycards.pasteHint')}></textarea>
    </label>
    {#if text.trim() !== ''}
      <p class="small" role="status">
        {list.terms.length === 0 ? t('mycards.pasteNone') : t(list.terms.length === 1 ? 'mycards.countOne' : 'mycards.count', { n: list.terms.length })}
        {#if list.terms.length > 0 && list.skipped.length > 0}<span class="muted">{t('mycards.pasteSkipped', { n: list.skipped.length })}</span>{/if}
      </p>
    {/if}
    <div class="cf-newcard-end">
      {#if !fixedDeck}
        <label class="cf-field">
          <span>{t('mycards.deck')}</span>
          <input type="text" maxlength="80" autocomplete="off" bind:value={deck} placeholder={t('mycards.defaultDeck')} />
        </label>
      {/if}
      <button type="button" class="cf-btn cf-btn-primary" disabled={list.terms.length === 0} onclick={add}>{t('mycards.addAll')}</button>
    </div>
  </div>
{/snippet}

{#if bare}{@render form()}
{:else}<details class="cf-mycards-paste" bind:open><summary>{label}</summary>{@render form()}</details>{/if}
