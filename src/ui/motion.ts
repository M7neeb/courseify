// Shared timing for Svelte transitions. They run as Web Animations, so the "Reduce motion" setting
// and the device's own preference have to be checked here; the CSS rule that stops animations
// does not reach them.
import { app } from '../core/state.svelte.ts';

export function prefersLessMotion(): boolean {
  return app.settings.reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** The given duration, or 0 when the learner asked for less motion. */
export function motionMs(ms: number): number {
  return prefersLessMotion() ? 0 : ms;
}

/** A quick start that settles softly, for things arriving on screen. */
export function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

/** The phone menu slides in from the left edge and back out the same way. */
export function slideFrom(_node: Element, { duration = 300 }: { duration?: number } = {}) {
  return {
    duration,
    easing: easeOutExpo,
    css: (t: number) => `transform: translateX(${(t - 1) * 100}%);`
  };
}

/** A short sideways shake for a wrong answer. Small and over quickly, so it reads as "no", not as alarm. */
export function shake(node: HTMLElement): void {
  if (prefersLessMotion() || typeof node.animate !== 'function') return;
  node.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(5px)' },
      { transform: 'translateX(-3px)' },
      { transform: 'translateX(2px)' },
      { transform: 'translateX(0)' }
    ],
    { duration: 320, easing: 'ease-out' }
  );
}

/**
 * The toast sinks and fades as it goes. It is centred with transform, so this moves `translate`.
 * From the moment it starts to leave it lets taps through to whatever is underneath.
 */
export function sink(node: Element, { duration = 200 }: { duration?: number } = {}) {
  (node as HTMLElement).style.pointerEvents = 'none';
  return {
    duration,
    easing: easeOutExpo,
    css: (t: number) => `opacity: ${t}; translate: 0 ${(1 - t) * 14}px;`
  };
}
