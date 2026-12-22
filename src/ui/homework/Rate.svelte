<script lang="ts">
  // How hard something is and how well it is known, in two taps.
  import type { Hard, Known, Rating } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { name, hard, known, onchange }: { name: string; hard: Hard; known: Known; onchange: (next: Rating) => void } = $props();
  const uid = $props.id();
</script>

<div class="cf-rate">
  <fieldset>
    <legend>{t('topics.hard')}<span class="sr-only">: {name}</span></legend>
    <div class="cf-rate-row">
      {#each [1, 2, 3] as const as n (n)}<label><input type="radio" name="{uid}-hard" value={n} checked={hard === n} onchange={() => onchange({ hard: n, known })} /><span>{t(`topics.hard.${n}`)}</span></label>{/each}
    </div>
  </fieldset>
  <fieldset>
    <legend>{t('topics.known')}<span class="sr-only">: {name}</span></legend>
    <div class="cf-rate-row">
      {#each [0, 1, 2, 3] as const as n (n)}<label><input type="radio" name="{uid}-known" value={n} checked={known === n} onchange={() => onchange({ hard, known: n })} /><span>{t(`topics.known.${n}`)}</span></label>{/each}
    </div>
  </fieldset>
</div>
