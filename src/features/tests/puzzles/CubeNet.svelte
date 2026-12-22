<script lang="ts">
  // Cube nets: a flat net with a mark on each face, and four cubes seen from front-right-above.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { CubeView, Face, NetFace } from '../../../core/iq/gen/cubeNet.ts';
  import { faceMatrix, MARK_POLYGONS, pointsAttr, project, type Side } from './geometry.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const net = $derived((item.spec as { net: NetFace[] }).net);
  const options = $derived(item.options as CubeView[]);
  const rows = $derived(Math.max(...net.map((f) => f.at[0])) + 1);
  const cols = $derived(Math.max(...net.map((f) => f.at[1])) + 1);

  const SIDES: Side[] = ['front', 'right', 'top'];
  // The cube's outline on screen: each visible face as a polygon.
  const OUTLINE: Record<Side, number[][]> = {
    top: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    right: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
    front: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]
  };
  const S = 100;
  const cubeFaces = SIDES.map((side) => ({ side, points: pointsAttr(OUTLINE[side].map((c) => project(c).map((v) => v * S) as [number, number])), matrix: faceMatrix(side, S).map((v) => v.toFixed(3)).join(' ') }));
  const corners = Object.values(OUTLINE).flat().map((c) => project(c).map((v) => v * S));
  const cubeView = (() => {
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const pad = 6;
    return `${Math.min(...xs) - pad} ${Math.min(...ys) - pad} ${Math.max(...xs) - Math.min(...xs) + 2 * pad} ${Math.max(...ys) - Math.min(...ys) + 2 * pad}`;
  })();
</script>

{#snippet mark(face: Face)}
  <g transform="rotate({face.turn} 50 50)">
    {#each MARK_POLYGONS[face.mark] as poly, i (i)}<polygon class="mark" points={pointsAttr(poly)} />{/each}
  </g>
{/snippet}

<div class="cf-iq-target">
  <svg class="cf-iq-net" viewBox="-4 -4 {cols * 100 + 8} {rows * 100 + 8}" style:aspect-ratio="{cols * 100 + 8} / {rows * 100 + 8}" aria-hidden="true">
    {#each net as face, i (i)}
      <g transform="translate({face.at[1] * 100} {face.at[0] * 100})">
        <rect class="side-top" width="100" height="100" />
        {@render mark(face)}
      </g>
    {/each}
  </svg>
</div>

<Options count={options.length} cols={options.length === 6 ? 3 : 4} narrowCols={2} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}
    <svg class="cf-iq-cube" viewBox={cubeView} aria-hidden="true">
      {#each cubeFaces as f (f.side)}
        <polygon class="side-{f.side}" points={f.points} />
        <g transform="matrix({f.matrix})"><g transform="scale(0.01)">{@render mark(options[i][f.side])}</g></g>
      {/each}
    </svg>
  {/snippet}
</Options>
