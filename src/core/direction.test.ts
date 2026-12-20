import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mostlyRightToLeft } from './direction.ts';

test('Urdu text reads right to left, even when it starts with a German word', () => {
  assert.equal(mostlyRightToLeft('جرمنی میں لوگ ملتے وقت سلام کرتے ہیں۔'), true);
  assert.equal(mostlyRightToLeft('ihr کے تین مطلب ہیں: «تم سب»، «اس عورت کا»'), true);
  assert.equal(mostlyRightToLeft('woher = کہاں سے → جواب میں aus'), true);
  assert.equal(mostlyRightToLeft('«Ich heiße Amna.» کا مطلب؟'), true);
});

test('German or English text, or a German line with a short Urdu gloss, stays left to right', () => {
  assert.equal(mostlyRightToLeft('In Deutschland grüßt man oft: Guten Tag.'), false);
  assert.equal(mostlyRightToLeft('Guten Morgen! Wie geht es Ihnen? Danke, gut. — صبح بخیر'), false);
  assert.equal(mostlyRightToLeft('3,50 € + 12'), false);
  assert.equal(mostlyRightToLeft(''), false);
});
