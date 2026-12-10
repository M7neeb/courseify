<script lang="ts">
  // Shown when no course in the library has enough terms for this game.
  import { t } from '../../i18n/i18n.ts';

  let { need }: { need: string } = $props();
</script>

<div class="cf-study-empty" data-testid="study-empty">
  <p class="cf-arcade-result-title">{t('study.emptyTitle')}</p>
  <p>{need}</p>
  <p class="muted small">{t('study.emptyHow')}</p>
  <div class="cf-arcade-result-actions">
    <a class="btn primary" href="#/library">{t('study.toLibrary')}</a>
    <a class="btn" href="#/import">{t('study.toImport')}</a>
  </div>
</div>
