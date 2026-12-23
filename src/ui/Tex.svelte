<script lang="ts">
  // One formula, with MathML for screen readers.
  import { renderTex } from '../core/markdown.ts';

  let { tex, display = false, tall = false }: { tex: string; display?: boolean; /** Full-size fractions inside a line. */ tall?: boolean } = $props();
</script>

{@html renderTex(tall ? `\\displaystyle ${tex}` : tex, display)}
