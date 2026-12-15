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
