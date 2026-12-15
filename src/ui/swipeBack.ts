// Swiping in from the left edge goes back a page, like in other iPhone apps. Only in the
// home-screen app: there iOS has no back button and no back swipe of its own, while in Safari the
// browser's own swipe already does this. The page follows the finger; letting go past a third of
// the screen, or with a quick flick, goes back.
import { skipPageTransition } from '../core/state.svelte.ts';
import { prefersLessMotion } from './motion.ts';
import { swipeDecision } from './swipeDecision.ts';

const EDGE = 24;

function standalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function canGoBack(): boolean {
  const nav = (window as Window & { navigation?: { canGoBack?: boolean } }).navigation;
  return typeof nav?.canGoBack === 'boolean' ? nav.canGoBack : history.length > 1;
}

// Places where a sideways drag means something else, or where going back would lose work.
const OWN_GESTURES = 'canvas, input, textarea, select, [contenteditable], dialog, [role="dialog"], .cf-board, .cf-drawer, .cf-overlay, [data-own-swipe]';

export function swipeBack(node: HTMLElement) {
  let startX = 0;
  let startY = 0;
  let startT = 0;
  let tracking = false;
  let engaged = false;
  let dx = 0;

  function reset() {
    tracking = false;
    engaged = false;
    dx = 0;
  }

  function settle(to: number, then?: () => void) {
    const from = node.style.translate || '0px 0px';
    node.style.translate = '';
    if (prefersLessMotion() || typeof node.animate !== 'function') {
      then?.();
      return;
    }
    const run = node.animate([{ translate: from }, { translate: `${to}px 0px` }], { duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
    run.onfinish = () => {
      then?.();
      // Let the new page paint before dropping the held position.
      requestAnimationFrame(() => run.cancel());
    };
  }

  function onStart(e: TouchEvent) {
    reset();
    const t = e.touches[0];
    if (e.touches.length !== 1 || !t || t.clientX > EDGE || !standalone() || !canGoBack()) return;
    if (e.target instanceof Element && e.target.closest(OWN_GESTURES)) return;
    tracking = true;
    startX = t.clientX;
    startY = t.clientY;
    startT = e.timeStamp;
  }

  function onMove(e: TouchEvent) {
    if (!tracking) return;
    const t = e.touches[0];
    if (!t) return;
    const x = t.clientX - startX;
    const y = t.clientY - startY;
    if (!engaged) {
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) {
        tracking = false;
        return;
      }
      if (x < 10) return;
      engaged = true;
    }
    e.preventDefault();
    dx = Math.max(0, x);
    if (!prefersLessMotion()) node.style.translate = `${dx}px 0px`;
  }

  function onEnd(e: TouchEvent) {
    if (!tracking || !engaged) {
      reset();
      return;
    }
    const decision = swipeDecision(dx, e.timeStamp - startT, window.innerWidth);
    reset();
    if (decision === 'back') {
      settle(window.innerWidth, () => {
        skipPageTransition();
        history.back();
      });
    } else {
      settle(0);
    }
  }

  function onCancel() {
    if (engaged) settle(0);
    reset();
  }

  window.addEventListener('touchstart', onStart, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onEnd);
  window.addEventListener('touchcancel', onCancel);
  return {
    destroy() {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
    }
  };
}
