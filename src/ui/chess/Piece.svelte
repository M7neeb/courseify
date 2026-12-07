<script lang="ts">
  // One chess piece in the chosen set: drawn pieces, or the font's chess symbols.
  import { chessPrefs } from './prefs.svelte.ts';

  let { piece, class: className = '', style = undefined, on = undefined }: { piece: string; class?: string; style?: string; on?: string } = $props();

  const FILLED: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const OUTLINE: Record<string, string> = { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' };
</script>

<span class={'cf-piece ' + className} data-color={piece[0]} data-piece={piece} data-set={chessPrefs.pieces} data-on={on} {style} aria-hidden="true">
  {#if chessPrefs.pieces === 'simple'}<span class="fill">{FILLED[piece[1] as string]}&#xFE0E;</span><span class="line">{OUTLINE[piece[1] as string]}&#xFE0E;</span>{/if}
</span>
