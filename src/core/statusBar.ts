// The iPhone home-screen app draws white clock and battery text over the top of the page
// (status bar style black-translucent). A light header needs a dark strip behind that text.

/** True when white text would be hard to read on this colour. Accepts #rgb and #rrggbb. */
export function needsDarkStrip(color: string): boolean {
  const hex = color.trim().replace('#', '');
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) return false;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  // Contrast of white on this colour below 3:1.
  return 1.05 / (lum + 0.05) < 3;
}
