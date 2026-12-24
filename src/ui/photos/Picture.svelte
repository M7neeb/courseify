<script lang="ts">
  // One picture of a card, with its covered spots. The one that is asked for stands out and opens.
  import type { Covers } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';
  import { photoUrl } from './load.ts';

  let { id, covers, open = false, all = false, alt = t('card.picture') }: { id: string; covers?: Covers; /** The spot asked for is uncovered. */ open?: boolean; /** Every spot covered, none asked for. */ all?: boolean; alt?: string } = $props();
  let url = $state('');
  let missing = $state(false);

  $effect(() => {
    let gone = false;
    let made: string | null = null;
    missing = false;
    void photoUrl(id).then((x) => {
      if (gone) return void (x && URL.revokeObjectURL(x));
      made = x;
      url = x ?? '';
      missing = x === null;
    });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  });
  const label = $derived(covers && !all ? t(open ? 'card.spotOpen' : 'card.spot', { n: covers.at + 1, total: covers.areas.length }) : alt);
</script>

<span class="cf-card-pic" class:loading={!url}>
  {#if url}
    <span class="cf-card-pic-in"><img src={url} alt={label} />{#each covers?.areas ?? [] as c, i (i)}{@const asked = !all && i === covers!.at}<span class="cf-spot" class:asked class:open={asked && open} style="left: {c.x}%; top: {c.y}%; width: {c.w}%; height: {c.h}%" aria-hidden="true">{#if asked && !open}?{/if}</span>{/each}</span>
  {:else if missing}<span class="cf-card-pic-none">{t('photo.missing')}</span>{/if}
</span>
