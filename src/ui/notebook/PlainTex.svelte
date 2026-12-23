<script lang="ts">
  // A typed formula, drawn. What cannot be drawn stays as it was typed.
  import { texFrom } from '../../core/plainTex.ts';
  import Tex from '../Tex.svelte';
  import katex from 'katex';

  let { text }: { text: string } = $props();
  const tex = $derived.by(() => {
    try {
      const made = texFrom(text);
      katex.renderToString(made, { throwOnError: true, strict: false });
      return made;
    } catch {
      return null;
    }
  });
</script>

{#if tex === null}{text}{:else}<Tex {tex} tall />{/if}
