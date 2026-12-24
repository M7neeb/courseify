<script lang="ts">
  // One side of a card: its picture, its text, or both.
  import type { CardFace, Side } from '../../core/cardPictures.ts';
  import { renderMarkdown } from '../../core/markdown.ts';
  import { cardMarkdown } from '../../core/ownCards.ts';
  import Picture from '../photos/Picture.svelte';

  let { card, side }: { card: CardFace; side: Side } = $props();
  /** The heading of a picture with covered spots stands above it on both sides. */
  const head = $derived(card.covers ? card.front.trim() : '');
  const text = $derived(card.covers && side === 'front' ? '' : card[side]);
</script>

{#if head}<span class="cf-card-head" dir="auto">{head}</span>{/if}
{#if side === 'back' && card.covers && card.picture}<Picture id={card.picture} covers={card.covers} open />
{:else if side === 'front' && card.picture}<Picture id={card.picture} covers={card.covers} />{/if}
{#if side === 'back' && card.backPicture}<Picture id={card.backPicture} />{/if}
{#if text.trim()}<span class="prose cf-card-text" dir="auto">{@html renderMarkdown(cardMarkdown(text))}</span>{/if}
