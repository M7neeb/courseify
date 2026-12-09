<script lang="ts">
  // A move written the chess.com way: the piece as a small picture, then the square ("♘f3").
  // Screen readers still get the letter.
  import { sanParts } from '../../core/chess.ts';
  import Piece from './Piece.svelte';

  let { san, color }: { san: string; color: 'w' | 'b' } = $props();
  const parts = $derived(sanParts(san));
</script>

<span class="cf-san">{#if parts.piece}<Piece piece={color + parts.piece.toLowerCase()} class="cf-san-piece" /><span class="sr-only">{parts.piece}</span>{/if}{parts.text}</span>
