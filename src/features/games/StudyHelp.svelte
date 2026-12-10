<script lang="ts">
  // The help mode switch under a study game, with what help does in this game.
  import type { RoundKeeper } from './roundKeeper.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { keeper, on, off }: { keeper: RoundKeeper; on: string; off: string } = $props();
  const help = $derived(!!keeper.round?.help);
</script>

<label class="cf-check cf-help-switch">
  <input type="checkbox" role="switch" checked={help && !keeper.helpOffNext} onchange={(e) => keeper.setHelp(e.currentTarget.checked)} />
  <span>{t('arcade.help')}</span>
</label>
<p class="muted small">{keeper.helpOffNext ? t('study.helpOffNext') : help ? on : off}</p>
