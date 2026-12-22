<script lang="ts">
  // In the header on a shared computer: saves to Drive, then empties the tab.
  import { t } from '../../i18n/i18n.ts';
  import { finishShared, sync } from './sync.svelte.ts';

  let busy = $state(false);

  async function finish() {
    busy = true;
    busy = await finishShared();
  }
</script>

{#if sync.shared}<button type="button" class="cf-btn cf-btn-primary cf-shared-out" disabled={busy} onclick={finish}>{t(busy ? 'shared.finishing' : 'shared.finish')}</button>{/if}
