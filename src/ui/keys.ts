/** Whether a key press is going into a text field (where the game must not react to it). A switch or button with focus doesn't count. */
export function typingIn(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'range'].includes(target.type);
  return target instanceof HTMLElement && target.isContentEditable;
}
