<script lang="ts">
  // How far a deck is, as one bar: firm, being learned, new.
  import { cardLevels, type OwnCard } from '../../core/ownCards.ts';
  import { t } from '../../i18n/i18n.ts';

  let { cards, words = false }: { cards: readonly OwnCard[]; /** Say it in words below the bar as well. */ words?: boolean } = $props();
  const levels = $derived(cardLevels(cards));
  const parts = $derived((['firm', 'learning', 'fresh'] as const).filter((k) => levels[k] > 0).map((k) => ({ k, n: levels[k] })));
  const text = $derived(parts.map(({ k, n }) => t(`deck.level.${k}`, { n })).join(', '));
</script>

{#if parts.length > 0}
  <span class="cf-deck-levels" role="img" aria-label={text}>{#each parts as { k, n } (k)}<span class={k} style:flex-grow={n}></span>{/each}</span>
  {#if words}<span class="cf-deck-legend" aria-hidden="true">{#each parts as { k, n } (k)}<span class={k}>{t(`deck.level.${k}`, { n })}</span>{/each}</span>{/if}
{/if}
