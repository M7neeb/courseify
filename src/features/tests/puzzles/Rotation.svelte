<script lang="ts">
  // Mental rotation: the target on top, four turned or mirrored copies to choose from.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { RotationOption, RotationSpec } from '../../../core/iq/gen/rotation.ts';
  import { bounds } from './geometry.ts';
  import Blocks from './Blocks.svelte';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const spec = $derived(item.spec as RotationSpec);
  const options = $derived(item.options as RotationOption[]);
  const flat = $derived(spec.target.every((b) => b[2] === 0));
  // One box for all five figures, big enough for the largest, so none looks bigger than it is.
  const box = $derived.by(() => {
    const shapes = [spec.target, ...options.map((o) => o.blocks)];
    if (flat) {
      const side = Math.max(...shapes.flatMap((s) => [0, 1].map((k) => Math.max(...s.map((b) => b[k])) + 1)));
      return { w: side + 0.6, h: side + 0.6 };
    }
    const sizes = shapes.map((s) => bounds([s]));
    const w = Math.max(...sizes.map((b) => b.maxX - b.minX));
    const h = Math.max(...sizes.map((b) => b.maxY - b.minY));
    return { w: w + 0.4, h: h + 0.4 };
  });
</script>

<div class="cf-iq-target"><Blocks blocks={spec.target} {flat} {box} /></div>

<Options count={options.length} cols={4} narrowCols={2} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}<Blocks blocks={options[i].blocks} {flat} {box} />{/snippet}
</Options>
