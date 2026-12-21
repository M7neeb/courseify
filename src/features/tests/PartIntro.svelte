<script lang="ts">
  // The page before each part: what comes, roughly how long, then the practice.
  import { t } from '../../i18n/i18n.ts';
  import type { TestId } from '../../core/iq/plans.ts';
  import type { IqPart } from '../../core/iq/types.ts';

  let { test, part, n, total, minutes, lang, onpractice }: { test: TestId; part: IqPart; n: number; total: number; minutes: number; lang: 'en' | 'de'; onpractice: () => void } = $props();
</script>

<section class="cf-iq-part">
  {#if total > 1}<p class="cf-tests-meta">{t('tests.run.partOf', { n, total })}</p>{/if}
  <h1>{total > 1 ? t('tests.part.' + part) : t(`tests.${test}.title`)}</h1>
  <p class="cf-tests-lead">{t(test === 'iq' ? `tests.intro.${part}` : `tests.intro.${test}.${part}`, { lang: t('tests.lang.' + lang) })}</p>
  <p>{part === 'memory' ? t('tests.intro.timeMemory', { min: minutes }) : t('tests.intro.time', { min: minutes })}</p>
  <button class="btn primary" type="button" onclick={onpractice}>{part === 'memory' ? t('tests.run.tryPracticeMemory') : t('tests.run.tryPractice')}</button>
</section>
