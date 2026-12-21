<script lang="ts">
  // The break between two parts.
  import { t } from '../../i18n/i18n.ts';
  import type { IqPart } from '../../core/iq/types.ts';

  let { done, total, next, minutes, ongo }: { done: number; total: number; next: IqPart; minutes: number; ongo: () => void } = $props();
</script>

<section class="cf-iq-part" data-testid="iq-pause">
  <h1>{t('tests.pause.done', { n: done, total })}</h1>
  <p class="cf-tests-lead">{t('tests.pause.breath')}</p>
  <p>{t('tests.pause.next', { part: t('tests.part.' + next), min: minutes })}</p>
  <button class="btn primary" type="button" onclick={ongo}>{t('tests.pause.go', { n: done + 1 })}</button>
</section>
