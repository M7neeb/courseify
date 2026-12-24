<script lang="ts">
  // The colour of a subject, chosen by hand. It then has it everywhere in the app.
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { HUES } from '../../core/subjectColors.ts';
  import { t } from '../../i18n/i18n.ts';
  import { subjectHue } from './color.svelte.ts';

  let { subject, name }: { subject: string; name: string } = $props();
  let open = $state(false);
  const now = $derived(subjectHue(name));

  function pick(hue: number | null) {
    const { [subject]: _, ...rest } = app.settings.subjectHues;
    void updateSettings({ subjectHues: hue === null ? rest : { ...rest, [subject]: hue } });
  }
</script>

<div class="cf-hues">
  <button type="button" class="cf-link" aria-expanded={open} onclick={() => (open = !open)}>{t('subjects.color')}</button>
  {#if open}
    <div class="cf-hues-row" role="radiogroup" aria-label={t('subjects.colorOf', { subject: name })}>
      {#each HUES as hue (hue)}<label style="--subject: {hue}"><input type="radio" name="hue-{subject}" checked={now === hue} onchange={() => pick(hue)} /><span class="sr-only">{t(`color.${hue}`)}</span></label>{/each}
    </div>
    {#if app.settings.subjectHues[subject] !== undefined}<button type="button" class="cf-link" onclick={() => pick(null)}>{t('subjects.colorUsual')}</button>{/if}
  {/if}
</div>
