import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAGRAM_MAX_CHARS, resolveDiagram, themeDiagramColours, usesPalette } from './diagram.ts';
import { validateCourse } from './validate.ts';
import type { Block } from './types.ts';

test('palette words become theme colours, fixed colours stay as drawn', () => {
  const svg = '<svg viewBox="0 0 10 10"><rect x="1" fill="soft" stroke="accent" width="5"/><text fill="ink">R</text><circle fill="#ff0000"/></svg>';
  const out = themeDiagramColours(svg);
  assert.match(out, /<rect x="1" width="5" style="fill:var\(--accent-soft\);stroke:var\(--accent\)"\/>/);
  assert.match(out, /<text style="fill:var\(--ink\)">R<\/text>/);
  assert.match(out, /<circle fill="#ff0000"\/>/);
  // An existing style is kept and the colour goes after it.
  assert.equal(themeDiagramColours('<path style="stroke-width:2" stroke="good"/>'), '<path style="stroke-width:2;stroke:var(--good)"/>');
  // Words are only colours inside colour attributes.
  assert.equal(themeDiagramColours('<text class="ink" id="accent">ink</text>'), '<text class="ink" id="accent">ink</text>');
});

test('a drawing counts as themed only when it uses palette words', () => {
  assert.equal(usesPalette('<svg><rect fill="accent"/></svg>'), true);
  assert.equal(usesPalette("<svg><rect stroke='Ink'/></svg>"), true);
  assert.equal(usesPalette('<svg><rect fill="#000"/><text>ink</text></svg>'), false);
});

test('a diagram has words for people who cannot see it, in the right language', () => {
  const block = { id: 'd', type: 'diagram', svg: '<svg/>', alt: 'A resistor', caption: 'Ohm', i18n: { de: { alt: 'Ein Widerstand', svg: '<svg id="de"/>' } } } as unknown as Block;
  assert.deepEqual(resolveDiagram(block, 'de'), { svg: '<svg id="de"/>', alt: 'Ein Widerstand', caption: 'Ohm' });
  assert.deepEqual(resolveDiagram(block, 'en'), { svg: '<svg/>', alt: 'A resistor', caption: 'Ohm' });
  // No alt: the caption stands in, so the picture is never unlabelled.
  assert.equal(resolveDiagram({ id: 'd', type: 'diagram', svg: '<svg/>', caption: 'Ohm' } as unknown as Block, 'en').alt, 'Ohm');
});

function courseWith(block: Record<string, unknown>) {
  return { schemaVersion: 2, id: 'c', title: 'C', modules: [{ id: 'm1', title: 'M', lessons: [{ id: 'l1', title: 'L', blocks: [block] }] }] };
}

test('the validator accepts diagrams and reports what would not show', () => {
  const ok = validateCourse(courseWith({ id: 'b', type: 'diagram', svg: '<svg viewBox="0 0 1 1"></svg>', alt: 'x' }));
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.warnings, []);
  assert.equal(validateCourse(courseWith({ id: 'b', type: 'diagram', alt: 'x' })).ok, false);
  const noAlt = validateCourse(courseWith({ id: 'b', type: 'diagram', svg: '<svg></svg>' }));
  assert.equal(noAlt.ok, true);
  assert.ok(noAlt.warnings.some((w) => w.includes('"alt"')));
  const huge = validateCourse(courseWith({ id: 'b', type: 'diagram', svg: '<svg>' + 'x'.repeat(DIAGRAM_MAX_CHARS) + '</svg>', alt: 'x' }));
  assert.ok(huge.warnings.some((w) => w.includes('longer than')));
  // An image without a description is still imported, with a warning.
  const img = validateCourse(courseWith({ id: 'b', type: 'image', url: null, searchTerm: 'ohm law diagram' }));
  assert.equal(img.ok, true);
  assert.ok(img.warnings.some((w) => w.includes('"alt"')));
});
