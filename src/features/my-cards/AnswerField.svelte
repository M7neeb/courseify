<script lang="ts">
  // A field for a word, with the letters a phone or a German keyboard makes hard to reach.
  let { value = $bindable(''), special, label, id, autofocus = false, field = $bindable(), onEnter, onfocus }: { value?: string; special: readonly string[]; label: string; id?: string; autofocus?: boolean; field?: HTMLInputElement; onEnter?: () => void; onfocus?: () => void } = $props();

  function put(c: string) {
    if (!field) return;
    const [a, b] = [field.selectionStart ?? value.length, field.selectionEnd ?? value.length];
    value = value.slice(0, a) + c + value.slice(b);
    const at = a + c.length;
    queueMicrotask(() => field?.setSelectionRange(at, at));
    field.focus();
  }
</script>

<div class="cf-word-field">
  <!-- svelte-ignore a11y_autofocus -->
  <input {id} bind:this={field} bind:value type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" {autofocus} aria-label={label} maxlength="120" {onfocus} onkeydown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }} />
  {#if special.length > 0}<div class="cf-word-keys">{#each special as c (c)}<button type="button" onpointerdown={(e) => e.preventDefault()} onclick={() => put(c)}>{c}</button>{/each}</div>{/if}
</div>
