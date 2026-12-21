<script lang="ts">
  // Paper folding: the sheet after each fold, then the punch, and six opened sheets to choose from.
  import { t } from '../../../i18n/i18n.ts';
  import type { BankItem } from '../../../core/iq/types.ts';
  import { sheetsAfter, type FoldSpec, type Holes, type Sheet } from '../../../core/iq/gen/fold.ts';
  import Options from './Options.svelte';

  let { item, picked, correct, disabled, onpick }: { item: BankItem; picked: number | null; correct: number | null; disabled: boolean; onpick: (i: number) => void } = $props();
  const spec = $derived(item.spec as FoldSpec);
  const options = $derived(item.options as Holes[]);
  const sheets = $derived(sheetsAfter(spec.folds));

  const FULL: Sheet = { x0: 0, x1: 4, y0: 0, y1: 4 };
  const SPOTS = Array.from({ length: 16 }, (_, i) => i);
  const inMask = (m: Holes) => SPOTS.filter((c) => m & (1 << c));
</script>

{#snippet paper(sheet: Sheet, holes: number[], folded: boolean)}
  <svg class="cf-iq-paper" viewBox="-2 -2 104 104" aria-hidden="true">
    {#if folded}<rect class="ghost" width="100" height="100" />{/if}
    <rect class="sheet" class:folded x={sheet.x0 * 25} y={sheet.y0 * 25} width={(sheet.x1 - sheet.x0) * 25} height={(sheet.y1 - sheet.y0) * 25} />
    {#each holes as c (c)}<circle class="hole" cx={(c % 4) * 25 + 12.5} cy={Math.floor(c / 4) * 25 + 12.5} r="6.5" />{/each}
  </svg>
{/snippet}

<ol class="cf-iq-folds">
  {#each sheets as sheet, i (i)}
    <li>{@render paper(sheet, [], true)}<span>{t('tests.fold.' + spec.folds[i])}</span></li>
  {/each}
  <li>{@render paper(sheets[sheets.length - 1], spec.punch, true)}<span>{t('tests.fold.punch')}</span></li>
</ol>

<Options count={options.length} cols={3} figure {picked} {correct} {disabled} {onpick}>
  {#snippet option(i)}{@render paper(FULL, inMask(options[i]), false)}{/snippet}
</Options>
