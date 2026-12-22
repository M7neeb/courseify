<script lang="ts">
  // How a study session went. The answer decides when the topic comes up again.
  import type { StudyLog } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { onpick }: { onpick: (went: StudyLog['went']) => void } = $props();
</script>

<div class="cf-went" role="group" aria-label={t('topics.went')}>
  <span>{t('topics.went')}</span>
  {#each ['bad', 'ok', 'good'] as const as w (w)}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => onpick(w)}>{t(`topics.went.${w}`)}</button>{/each}
</div>
