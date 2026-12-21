<script lang="ts">
  // Balance scales: the given scales are level; the last one asks how many circles balance it.
  import type { BankItem } from '../../../core/iq/types.ts';
  import type { BalanceSpec, Shape } from '../../../core/iq/gen/balance.ts';
  import { pointsAttr, shapePoints } from './geometry.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const spec = $derived(item.spec as BalanceSpec);
  const options = $derived(item.options as number[]);

  const ORDER: Shape[] = ['circle', 'square', 'triangle', 'star', 'hexagon'];
  /** A pan's shapes laid out in rows of five, bottom row first, centred on cx. */
  function place(side: Partial<Record<Shape, number>>, cx: number): { shape: Shape; x: number; y: number }[] {
    const list = ORDER.flatMap((s) => Array.from({ length: side[s] ?? 0 }, () => s));
    return list.map((shape, i) => {
      const row = Math.floor(i / 5);
      const inRow = Math.min(5, list.length - row * 5);
      return { shape, x: cx + ((i % 5) - (inRow - 1) / 2) * 21, y: 92 - row * 21 };
    });
  }
  const scales = $derived([...spec.given.map((p) => ({ left: p.left, right: p.right as Partial<Record<Shape, number>> | null })), { left: spec.ask, right: null }]);
</script>

<div class="cf-iq-scales">
  {#each scales as scale, k (k)}
    <svg class="cf-iq-scale" class:ask={!scale.right} viewBox="0 0 320 120" role="img" aria-hidden="true">
      <line class="beam" x1="30" y1="30" x2="290" y2="30" />
      <polygon class="stand" points="160,30 145,114 175,114" />
      <line class="string" x1="40" y1="30" x2="40" y2="106" />
      <line class="string" x1="130" y1="30" x2="130" y2="106" />
      <line class="string" x1="190" y1="30" x2="190" y2="106" />
      <line class="string" x1="280" y1="30" x2="280" y2="106" />
      <line class="pan" x1="30" y1="106" x2="140" y2="106" />
      <line class="pan" x1="180" y1="106" x2="290" y2="106" />
      {#each [...place(scale.left, 85), ...(scale.right ? place(scale.right, 235) : [])] as s, i (i)}
        {#if s.shape === 'circle'}
          <circle class="f-ink" cx={s.x} cy={s.y} r="9" />
        {:else}
          <polygon class="f-muted" points={pointsAttr(shapePoints(s.shape, 10.5))} transform="translate({s.x} {s.y})" />
        {/if}
      {/each}
      {#if !scale.right}<text class="cf-iq-scale-q" x="235" y="96" text-anchor="middle">?</text>{/if}
    </svg>
  {/each}
</div>

<Options count={options.length} cols={5} {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}<span class="cf-iq-option-text">{options[i]}</span>{/snippet}
</Options>
