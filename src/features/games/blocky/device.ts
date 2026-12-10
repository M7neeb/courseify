// Blocky is played with a keyboard and a mouse, so it is offered only where the main pointer is a mouse
// or a trackpad. Phones and tablets (fingers) don't get it.
export function canPlayBlocky(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches;
}
