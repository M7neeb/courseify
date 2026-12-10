<script lang="ts">
  // Which course (and unit) a study game takes its terms from. Changing it starts a new round.
  import type { RoundKeeper } from './roundKeeper.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { keeper }: { keeper: RoundKeeper } = $props();

  const course = $derived(keeper.choices.find((c) => c.id === keeper.round?.courseId));

  // Let go of the picker, so Enter afterwards sends a guess instead of going to the list.
  function pick(el: HTMLSelectElement, courseId: string, moduleId: string | undefined) {
    el.blur();
    void keeper.next(courseId, moduleId);
  }
</script>

<div class="cf-study-bar">
  <label class="cf-study-pick">
    <span>{t('study.course')}</span>
    <select value={keeper.round?.courseId ?? ''} onchange={(e) => pick(e.currentTarget, e.currentTarget.value, undefined)} data-testid="study-course">
      {#each keeper.choices as c (c.id)}<option value={c.id}>{c.title}</option>{/each}
    </select>
  </label>
  {#if course && course.units.length > 1}
    <label class="cf-study-pick">
      <span>{t('study.unit')}</span>
      <select value={keeper.round?.moduleId ?? ''} onchange={(e) => pick(e.currentTarget, course.id, e.currentTarget.value || undefined)} data-testid="study-unit">
        <option value="">{t('study.allUnits')}</option>
        {#each course.units as u (u.id)}<option value={u.id}>{u.title}</option>{/each}
      </select>
    </label>
  {/if}
</div>
