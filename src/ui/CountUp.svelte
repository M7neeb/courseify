<script lang="ts">
  // A number that counts from the value the learner last saw to the current one. The last seen
  // value is kept per `id` in localStorage. The count is over within a second, so a screen reader
  // reaching it reads the final number.
  import { onMount, untrack } from 'svelte';
  import { countAt, countFrom, countMs } from '../core/countUp.ts';
  import { prefersLessMotion } from './motion.ts';

  let { value, id, format = (n: number) => String(n) }: { value: number; id: string; format?: (n: number) => string } = $props();

  const KEY = 'courseify.seen.';
  let shown = $state<number | null>(null);
  let raf = 0;

  function read(): unknown {
    try {
      const raw = localStorage.getItem(KEY + id);
      return raw === null ? undefined : Number(raw);
    } catch {
      return undefined;
    }
  }

  function remember(n: number) {
    try {
      localStorage.setItem(KEY + id, String(n));
    } catch {
      // Private mode: the number just shows without counting.
    }
  }

  function run(from: number, to: number) {
    cancelAnimationFrame(raf);
    const ms = countMs(from, to);
    const start = performance.now();
    const step = (now: number) => {
      const k = (now - start) / ms;
      shown = countAt(from, to, k);
      if (k < 1) raf = requestAnimationFrame(step);
      else shown = null;
    };
    shown = from;
    raf = requestAnimationFrame(step);
  }

  onMount(() => {
    const to = untrack(() => value);
    const from = countFrom(read(), to);
    remember(to);
    if (from !== null && !prefersLessMotion()) run(from, to);
    return () => cancelAnimationFrame(raf);
  });

  // A change while the screen is open (points arriving) counts from what was on screen.
  let last = untrack(() => value);
  $effect(() => {
    const to = value;
    if (to === last) return;
    const from = shown ?? last;
    last = to;
    remember(to);
    if (prefersLessMotion()) shown = null;
    else run(from, to);
  });
</script>

<span class="cf-countup">{format(shown ?? value)}</span>
