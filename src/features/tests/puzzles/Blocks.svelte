<script lang="ts">
  // A shape made of cubes (3D) or squares (flat), drawn in a box of the given size so every figure
  // of one puzzle shares the same scale.
  import type { Block } from '../../../core/iq/gen/rotation.ts';
  import { blockFaces, pointsAttr } from './geometry.ts';

  let { blocks, flat, box }: { blocks: Block[]; flat: boolean; box: { w: number; h: number } } = $props();

  const faces = $derived(flat ? [] : blockFaces(blocks));
  const view = $derived.by(() => {
    const pts = flat ? blocks.flatMap((b) => [[b[0], -b[1] - 1], [b[0] + 1, -b[1]]]) : faces.flatMap((f) => f.points);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return `${cx - box.w / 2} ${cy - box.h / 2} ${box.w} ${box.h}`;
  });
</script>

<svg class="cf-iq-blocks" viewBox={view} aria-hidden="true">
  {#if flat}
    {#each blocks as b (b.join())}
      <rect class="side-top" x={b[0]} y={-b[1] - 1} width="1" height="1" />
    {/each}
  {:else}
    {#each faces as f, i (i)}
      <polygon class="side-{f.side}" points={pointsAttr(f.points)} />
    {/each}
  {/if}
</svg>
