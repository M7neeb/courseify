<script lang="ts">
  // Dictation in the drills: German or English sentences by level.
  import { dictationsOf, type DictationLang } from '../../core/dictation.ts';
  import type { Level } from '../../core/drills.ts';
  import Dictation from '../language/Dictation.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { level, onResult }: { level: Level; onResult?: (r: { firstTry: boolean; solved: boolean }) => void } = $props();
  const KEY = 'courseify:dictation';
  const kept = () => {
    try {
      return localStorage.getItem(KEY) === 'en' ? 'en' : 'de';
    } catch {
      return 'de';
    }
  };
  let lang = $state<DictationLang>(kept());
  function choose(to: DictationLang) {
    lang = to;
    try {
      localStorage.setItem(KEY, to);
    } catch {
      /* not kept */
    }
  }
</script>

<div class="cf-segmented" role="group" aria-label={t('dictation.language')}>
  {#each ['de', 'en'] as const as l (l)}<button type="button" aria-pressed={lang === l} onclick={() => choose(l)}>{t(`dictation.${l}`)}</button>{/each}
</div>
{#key `${lang}${level}`}<Dictation items={dictationsOf(lang, level)} {lang} voiceName={lang === 'de' ? 'de-DE' : 'en-GB'} {onResult} />{/key}
