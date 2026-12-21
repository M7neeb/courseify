<script lang="ts">
  // One cell of a pattern grid (or one figure of an odd-one-out row): its shapes in a 100 x 100 box.
  import type { Cell } from '../../../core/iq/gen/matrix.ts';
  import { pointsAttr, shapePoints, SIZE_R, slots } from './geometry.ts';

  let { cell }: { cell: Cell } = $props();
  const layout = $derived(slots(cell.shapes.length));
</script>

<svg class="cf-iq-cell" viewBox="0 0 100 100" aria-hidden="true">
  {#each cell.shapes as s, i (i)}
    {@const [x, y] = layout.at[s.pos] ?? layout.at[i]}
    {@const r = SIZE_R[s.size] * layout.scale}
    {#if s.kind === 'circle'}
      <circle class="f-{s.fill}" cx={x} cy={y} {r} />
    {:else}
      <polygon class="f-{s.fill}" points={pointsAttr(shapePoints(s.kind, r))} transform="translate({x} {y}) rotate({s.rot})" />
    {/if}
  {/each}
</svg>
