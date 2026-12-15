// A short buzz on right and wrong answers, only when the learner turned it on in Settings.
// Android browsers have navigator.vibrate. Safari on the iPhone has no vibration API, but since
// iOS 17.4 tapping a switch-style checkbox gives a system tick, so a hidden one is clicked there.
// Both only work inside a tap, which is where answers are checked.
import { app } from '../core/state.svelte.ts';

export type Buzz = 'right' | 'wrong';

const PATTERN: Record<Buzz, number | number[]> = { right: 12, wrong: [18, 60, 18] };

let switchLabel: HTMLLabelElement | undefined;

function iosTick() {
  if (!switchLabel) {
    switchLabel = document.createElement('label');
    switchLabel.setAttribute('aria-hidden', 'true');
    switchLabel.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-99px';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    switchLabel.append(input);
    document.body.append(switchLabel);
  }
  switchLabel.click();
}

export function buzz(kind: Buzz): void {
  if (!app.settings.haptics || typeof document === 'undefined') return;
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate(PATTERN[kind]);
    return;
  }
  iosTick();
  if (kind === 'wrong') setTimeout(iosTick, 90);
}
