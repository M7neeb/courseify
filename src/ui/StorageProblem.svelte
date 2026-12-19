<script lang="ts">
  import { t } from '../i18n/i18n.ts';
</script>

<div class="cf-storage-problem" role="alert">
  <h2>{t('storage.problemTitle')}</h2>
  <p>{t('storage.problemBody')}</p>
  <button type="button" class="cf-btn cf-btn-secondary" onclick={() => location.reload()}>{t('storage.retry')}</button>
</div>
