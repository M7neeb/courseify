<script lang="ts">
  // The three ways to new cards in one place: type one, paste a list, draw on a picture.
  import { untrack } from 'svelte';
  import NewCard from './NewCard.svelte';
  import PasteCards from './PasteCards.svelte';
  import PictureCards from './PictureCards.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { deck = '', fixedDeck = false, start = 'one' }: { deck?: string; fixedDeck?: boolean; start?: 'one' | 'many' | 'picture' } = $props();
  const WAYS = ['one', 'many', 'picture'] as const;
  let way = $state<(typeof WAYS)[number]>(untrack(() => start));
</script>

<div class="cf-add-cards">
  <div class="cf-segmented" role="group" aria-label={t('mycards.ways')}>
    {#each WAYS as w (w)}<button type="button" aria-pressed={way === w} onclick={() => (way = w)}>{t(`mycards.way.${w}`)}</button>{/each}
  </div>
  <!-- Kept in the page, so that nothing typed is lost on a look at another way. -->
  <div hidden={way !== 'one'}><NewCard {deck} {fixedDeck} /></div>
  <div hidden={way !== 'many'}><PasteCards {deck} {fixedDeck} bare /></div>
  <div hidden={way !== 'picture'}><PictureCards {deck} {fixedDeck} /></div>
</div>
