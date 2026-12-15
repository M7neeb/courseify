// Sends a short text (a daily result) through the phone's share sheet, or copies it where there is none.

import { copyText } from './clipboard.ts';

export type ShareTextResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function shareText(text: string): Promise<ShareTextResult> {
  // Desktop browsers that offer share() often open a small system dialog with no chat apps in it;
  // copying is what people expect there.
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (touch && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}
