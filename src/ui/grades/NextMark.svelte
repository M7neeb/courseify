<script lang="ts">
  // What the next test has to be for the average the learner wants.
  import { app } from '../../core/state.svelte.ts';
  import { defaultTarget, neededMark, WEIGHTS, type Subject } from '../../core/grades.ts';
  import { t } from '../../i18n/i18n.ts';

  let { subject }: { subject: Subject } = $props();

  const number = (n: number) => n.toLocaleString(app.settings.uiLanguage, { maximumFractionDigits: 2, useGrouping: false });
  const BEST = { marks: 1, points: 15, percent: 100 };
  let typed = $state<string | null>(null);
  /** Follows the average until the learner writes their own. */
  const target = $derived(typed ?? number(defaultTarget(subject.average, subject.scale)));
  let weight = $state(1);
  const goal = $derived(/^\s*\d{1,3}([.,]\d+)?\s*%?\s*$/.test(target) ? Number.parseFloat(target.replace(',', '.')) : null);
  const need = $derived(goal === null ? null : neededMark(subject.marks, weight, goal));
</script>

<details class="cf-grades-next">
  <summary>{t('grades.next')}</summary>
  <div class="cf-gradeform">
    <label class="cf-field"><span>{t('grades.target')}</span><input type="text" maxlength="8" autocomplete="off" value={target} oninput={(e) => (typed = e.currentTarget.value)} /></label>
    <label class="cf-field"><span>{t('grades.nextWeight')}</span>
      <select bind:value={weight}>{#each WEIGHTS as w (w)}<option value={w}>{w === 1 ? t('grades.once') : t('grades.times', { n: number(w) })}</option>{/each}</select>
    </label>
    <p class="cf-gradeform-wide" role="status">
      {#if need === null}{t('grades.targetUnclear')}
      {:else if need === 'any'}{t('grades.needAny')}
      {:else if need === 'impossible'}{t('grades.needNone')}
      {:else if need === BEST[subject.scale]}{t('grades.needBest')}
      {:else}{t(`grades.need.${subject.scale}`, { n: number(need) })}{/if}
    </p>
  </div>
</details>
