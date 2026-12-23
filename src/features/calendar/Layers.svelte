<script lang="ts">
  // Shows and hides parts of the calendar. Each switch looks like what it stands for, so it is the key as well.
  import { CALENDAR_LAYERS } from '../../core/settings.ts';
  import { shows, toggleLayer } from '../../ui/calendar/layers.ts';
  import { t } from '../../i18n/i18n.ts';
</script>

<div class="cf-layers" role="group" aria-label={t('calendar.layers')}>
  {#each CALENDAR_LAYERS as layer (layer)}
    <button type="button" aria-pressed={shows(layer)} onclick={() => toggleLayer(layer)}><span class="cf-layer-mark {layer}" aria-hidden="true"></span>{t(`calendar.layer.${layer}`)}</button>
  {/each}
</div>
