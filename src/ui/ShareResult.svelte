<script lang="ts">
  // The Share button under a daily result. The text is built by the game; this only sends it.
  import { shareText } from './shareText.ts';
  import { t } from '../i18n/i18n.ts';

  let { text, testid = 'share-result' }: { text: string; testid?: string } = $props();
  let note = $state('');

  async function share() {
    const result = await shareText(text);
    note = result === 'copied' ? t('share.copied') : result === 'failed' ? t('share.failed') : '';
  }
</script>

<div class="cf-share-result">
  <button type="button" class="btn" data-testid={testid} onclick={share}>
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 3v10M6 7l4-4 4 4M4 12v4h12v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
    {t('share.result')}
  </button>
  {#if note}<span class="cf-share-note" role="status">{note}</span>{/if}
</div>
