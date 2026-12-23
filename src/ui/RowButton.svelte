<script lang="ts">
  // A small action at the end of a row: a pencil, a bin or a cross, named for screen readers and on hover.
  import NavIcon from './NavIcon.svelte';

  let { icon, label, onclick }: { icon: 'edit' | 'trash' | 'close'; label: string; onclick: () => void } = $props();
</script>

<button type="button" class="cf-row-btn" aria-label={label} title={label} {onclick}><NavIcon name={icon} size={18} /></button>
