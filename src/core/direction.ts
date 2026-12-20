// Writing direction of course text. Urdu, Arabic and Hebrew run right to left; a block in such a
// course may still hold a German example line, which should stay left to right.

const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/gu;
const LTR_LETTER = /[A-Za-z\u00C0-\u024F]/gu;

/**
 * True when a text is mainly right-to-left (Arabic, Urdu, Hebrew). Those scripts leave out most vowels,
 * so a word has far fewer letters than its German neighbour: one Urdu letter counts as three Latin ones.
 * That keeps "«Ich heiße Amna.» کا مطلب؟" right to left, and a German line with a short gloss left to right.
 */
export function mostlyRightToLeft(text: string): boolean {
  const rtl = text.match(RTL_LETTER)?.length ?? 0;
  return rtl > 0 && rtl * 3 > (text.match(LTR_LETTER)?.length ?? 0);
}
