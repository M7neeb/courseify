<script lang="ts">
  // The on-screen letter keyboard for word guess and Hangman. Letters are coloured by what is known
  // about them; Enter and delete appear only when the game uses them.
  import type { LetterMark } from '../../core/studyGames.ts';
  import { t } from '../../i18n/i18n.ts';

  let {
    rows,
    marks,
    used = new Set<string>(),
    disabled = false,
    onletter,
    onenter,
    onback
  }: {
    rows: string[][];
    marks: Map<string, LetterMark>;
    /** Letters that can't be pressed again (Hangman). */
    used?: Set<string>;
    disabled?: boolean;
    onletter: (letter: string) => void;
    onenter?: () => void;
    onback?: () => void;
  } = $props();
</script>

<div class="cf-lkeys" role="group" aria-label={t('keys.label')} data-testid="letter-keys">
  {#each rows as row, r (r)}
    <div class="cf-lkeys-row">
      {#if r === rows.length - 1 && onenter}
        <button type="button" class="cf-lkey wide" onclick={onenter} {disabled}>{t('keys.enter')}</button>
      {/if}
      {#each row as letter (letter)}
        <button
          type="button"
          class="cf-lkey"
          data-mark={marks.get(letter)}
          data-key={letter}
          disabled={disabled || used.has(letter)}
          aria-label={marks.get(letter) ? `${letter}, ${t('keys.mark.' + marks.get(letter))}` : letter}
          onclick={() => onletter(letter)}
        >{letter}</button>
      {/each}
      {#if r === rows.length - 1 && onback}
        <button type="button" class="cf-lkey wide" onclick={onback} {disabled} aria-label={t('keys.back')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-6-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /><path d="m12 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        </button>
      {/if}
    </div>
  {/each}
</div>
