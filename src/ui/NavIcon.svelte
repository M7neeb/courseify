<script lang="ts">
  // Inline stroke icons. No emoji, no icon font, no network — just SVG paths that inherit the
  // surrounding text colour.
  let { name, size = 20 }: { name: string; size?: number } = $props();
</script>

<svg
  class="icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'library'}
    <path d="M4 4.5h5.5A2.5 2.5 0 0 1 12 7v12.5a2 2 0 0 0-2-2H4z" />
    <path d="M20 4.5h-5.5A2.5 2.5 0 0 0 12 7v12.5a2 2 0 0 1 2-2h6z" />
  {:else if name === 'stats'}
    <path d="M5 20V11" />
    <path d="M12 20V4" />
    <path d="M19 20v-6" />
  {:else if name === 'import'}
    <path d="M12 3v10" />
    <path d="M8 9l4 4 4-4" />
    <path d="M5 20h14" />
  {:else if name === 'plus'}
    <path d="M12 5v14M5 12h14" />
  {:else if name === 'ask'}
    <path d="M4 5.5h16v11h-8.5L7 20.5v-4H4z" />
    <path d="M8.5 9.5h7M8.5 12.7h4.5" />
  {:else if name === 'send'}
    <path d="M12 19.5V5M6 11l6-6 6 6" />
  {:else if name === 'down'}
    <path d="m6 9.5 6 6 6-6" />
  {:else if name === 'mail'}
    <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" />
  {:else if name === 'bell'}
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />
  {:else if name === 'camera'}
    <path d="M4 7.5h3.5L9 5h6l1.5 2.5H20v11H4z" />
    <circle cx="12" cy="12.8" r="3.2" />
  {:else if name === 'create'}
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="M12 8.5v7" />
    <path d="M8.5 12h7" />
  {:else if name === 'bookmark'}
    <path d="M6 4h12v16l-6-4.5L6 20z" />
  {:else if name === 'expand'}
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  {:else if name === 'edit'}
    <path d="M4 20h4L19.2 8.8a2 2 0 0 0 0-2.8L18 4.8a2 2 0 0 0-2.8 0L4 16z" /><path d="M13.5 6.5 17.5 10.5" />
  {:else if name === 'settings'}
    <path d="m10.2 3 .4-1h2.8l.4 1a8 8 0 0 1 1.5.6l1-.5 2 2-.5 1a8 8 0 0 1 .6 1.5l1 .4v2.8l-1 .4a8 8 0 0 1-.6 1.5l.5 1-2 2-1-.5a8 8 0 0 1-1.5.6l-.4 1h-2.8l-.4-1a8 8 0 0 1-1.5-.6l-1 .5-2-2 .5-1a8 8 0 0 1-.6-1.5l-1-.4V8.1l1-.4a8 8 0 0 1 .6-1.5l-.5-1 2-2 1 .5a8 8 0 0 1 1.5-.7Z" transform="translate(1.3 1.4) scale(.88)" />
    <circle cx="12" cy="12" r="3" />
  {:else if name === 'review'}
    <circle cx="12" cy="12" r="9" />
    <path d="M8.3 12.4l2.5 2.5 4.9-5.3" />
  {:else if name === 'volume'}
    <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5H4z" fill="currentColor" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" />
  {:else if name === 'check'}
    <path d="M5 12.5l4.5 4.5L19 7" />
  {:else if name === 'globe'}
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5Z" />
  {:else if name === 'lock'}
    <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  {:else if name === 'cards'}
    <rect x="3.5" y="8" width="13" height="12" rx="2" />
    <path d="M7.5 5h11a2 2 0 0 1 2 2v9" />
  {:else if name === 'notes'}
    <path d="M6 3.5h8.5L19 8v12.5H6Z" />
    <path d="M14 3.5V8.5h5M9 12.5h7M9 16h5" />
  {:else if name === 'calendar'}
    <rect x="4" y="5" width="16" height="15.5" rx="1.5" />
    <path d="M8 3v4M16 3v4M4 10h16" />
    <path d="M13.5 13.5h3v3h-3z" />
  {:else if name === 'link'}
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  {:else if name === 'subjects'}
    <path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z" />
    <path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18M9 8.5h5" />
  {:else if name === 'timetable'}
    <rect x="4" y="5" width="16" height="15" rx="1.5" />
    <path d="M4 10h16M9.5 10v10M14.5 10v10M4 15h16" />
  {:else if name === 'homework'}
    <rect x="4" y="5" width="16" height="15.5" rx="1.5" />
    <path d="M8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-4.5" />
  {:else if name === 'grades'}
    <circle cx="12" cy="9" r="5.5" />
    <path d="M8.5 13.5 7 21l5-2.8L17 21l-1.5-7.5" />
  {:else if name === 'timer'}
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M12 9.5v4l2.5 1.5M9.5 3h5" />
  {:else if name === 'trash'}
    <path d="M4 7h16" />
    <path d="M9.5 7V5.4A1.4 1.4 0 0 1 10.9 4h2.2a1.4 1.4 0 0 1 1.4 1.4V7" />
    <path d="M6.5 7l.8 11.2A2 2 0 0 0 9.3 20h5.4a2 2 0 0 0 2-1.8L17.5 7" />
  {:else if name === 'menu'}
    <path d="M4 7h16M4 12h16M4 17h16" />
  {:else if name === 'back'}
    <path d="M19 12H5.5M11 6l-6 6 6 6" />
  {:else if name === 'close'}
    <path d="M6 6l12 12M18 6L6 18" />
  {:else if name === 'dashboard'}
    <rect x="3.5" y="4" width="7" height="7" rx="1.5" />
    <rect x="13.5" y="4" width="7" height="4" rx="1.5" />
    <rect x="13.5" y="11" width="7" height="9" rx="1.5" />
    <rect x="3.5" y="14" width="7" height="6" rx="1.5" />
  {:else if name === 'profile'}
    <circle cx="12" cy="8" r="3.5" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  {:else if name === 'home'}
    <path d="M4 10.5 12 4l8 6.5" />
    <path d="M6.5 9.5V20h11V9.5" />
  {:else if name === 'flame'}
    <path d="M12 3.2c2.6 3.1 4.9 5.2 4.9 8.8a4.9 4.9 0 1 1-9.8 0c0-1.5.5-2.7 1.4-3.8.5 1 1.2 1.7 2.1 2.1-.4-2.5.2-5.1 1.4-7.1Z" />
  {:else if name === 'search'}
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  {:else if name === 'play'}
    <path d="M8 5.5v13l11-6.5z" />
  {:else if name === 'calc'}
    <rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h3.5" />
  {:else if name === 'formula'}
    <path d="M17.5 7.5V5H6.5l6 7-6 7h11v-2.5" />
  {:else if name === 'star' || name === 'star-on'}
    <path fill={name === 'star-on' ? 'currentColor' : 'none'} d="M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z" />
  {:else if name === 'exercise'}
    <path d="M4 6.5h16M4 12h16M4 17.5h9" />
    <circle cx="18.5" cy="17.5" r="1.7" />
  {:else if name === 'article'}
    <path d="M6.5 3.5h7L18.5 8v12.5h-12z" />
    <path d="M13.5 3.5V8h5" />
    <path d="M9 12.5h6M9 16h6" />
  {:else if name === 'games'}
    <path d="M8 7.5h8a4.5 4.5 0 0 1 4.4 5.5l-.8 3.5a1.9 1.9 0 0 1-3.3.8L14.6 15H9.4l-1.7 2.3a1.9 1.9 0 0 1-3.3-.8L3.6 13A4.5 4.5 0 0 1 8 7.5Z" />
    <path d="M8.5 9.8v3.4M6.8 11.5h3.4" />
    <circle cx="15.2" cy="10.6" r="1" fill="currentColor" stroke="none" />
    <circle cx="17.2" cy="12.6" r="1" fill="currentColor" stroke="none" />
  {:else if name === 'tests'}
    <path d="M9 4.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-13a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="3" rx="1" />
    <path d="M8.5 13.2l2.3 2.3 4.7-4.8" />
  {/if}
</svg>
