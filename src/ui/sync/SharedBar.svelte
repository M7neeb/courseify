<script lang="ts">
  // On a shared computer: says so at the top of every page. After leaving, one note about Google itself.
  import { justLeft } from '../../core/shared.ts';
  import { t } from '../../i18n/i18n.ts';
  import { sync } from './sync.svelte.ts';

  let left = $state(justLeft());
</script>

{#if sync.shared}
  <aside class="cf-shared" aria-label={t('shared.label')}>
    <p>{t('shared.bar')}</p>
  </aside>
{:else if left}
  <aside class="cf-shared" aria-label={t('shared.label')}>
    <p role="status">{t('shared.left')} <a href="https://accounts.google.com/Logout" target="_blank" rel="noreferrer">{t('shared.google')}</a></p>
    <button type="button" onclick={() => (left = false)}>{t('shared.ok')}</button>
  </aside>
{/if}
