<script lang="ts">
  // The page before each part: what comes, roughly how long, then the practice.
  import { t } from '../../i18n/i18n.ts';
  import type { IqPart } from '../../core/iq/types.ts';

  let { part, n, minutes, lang, onpractice }: { part: IqPart; n: number; minutes: number; lang: 'en' | 'de'; onpractice: () => void } = $props();
</script>

<section class="cf-iq-part">
  <p class="cf-tests-meta">{t('tests.run.partOf', { n })}</p>
  <h1>{t('tests.part.' + part)}</h1>
  <p class="cf-tests-lead">{t('tests.intro.' + part, { lang: t('tests.lang.' + lang) })}</p>
  <p>{part === 'memory' ? t('tests.intro.timeMemory', { min: minutes }) : t('tests.intro.time', { min: minutes })}</p>
  <button class="btn primary" type="button" onclick={onpractice}>{part === 'memory' ? t('tests.run.tryPracticeMemory') : t('tests.run.tryPractice')}</button>
</section>
