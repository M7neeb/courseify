import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commonsSearchUrl, normalizeCredit, parseCommons, plainText, searchCommons } from './commons.ts';

function page(index: number, title: string, mime: string, licence: string, extra: Record<string, unknown> = {}) {
  return {
    index,
    title,
    imageinfo: [
      {
        mime,
        thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${index}.png/960px-${index}.png`,
        descriptionurl: `https://commons.wikimedia.org/wiki/${title}`,
        extmetadata: { LicenseShortName: { value: licence }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: '<a href="//x">Ada &amp; Bo</a>' }, ...extra }
      }
    ]
  };
}

const answer = {
  query: {
    pages: {
      '9': page(2, 'File:Second.svg', 'image/svg+xml', 'CC BY 4.0'),
      '7': page(1, 'File:First diagram.png', 'image/png', 'CC BY-SA 3.0'),
      '3': page(3, 'File:Logo.png', 'image/png', 'Fair use'),
      '4': page(4, 'File:Talk.pdf', 'application/pdf', 'CC BY 4.0'),
      '5': page(5, 'File:Old map.jpg', 'image/jpeg', 'Public domain'),
      '6': page(6, 'File:Zero.png', 'image/png', 'CC0')
    }
  }
};

test('only free pictures are offered, in search order, with their credit', () => {
  const pictures = parseCommons(answer);
  assert.deepEqual(pictures.map((p) => p.title), ['First diagram', 'Second', 'Old map', 'Zero']);
  const first = pictures[0]!;
  assert.equal(first.credit.licence, 'CC BY-SA 3.0');
  assert.equal(first.credit.author, 'Ada & Bo');
  assert.equal(first.credit.source, 'https://commons.wikimedia.org/wiki/File:First diagram.png');
  assert.match(first.thumb, /\/330px-1\.png$/);
});

test('broken or odd answers give no pictures instead of throwing', () => {
  assert.deepEqual(parseCommons(null), []);
  assert.deepEqual(parseCommons({}), []);
  assert.deepEqual(parseCommons({ query: { pages: { 1: { title: 'x' } } } }), []);
  // A thumbnail from anywhere but Wikimedia's upload server is not trusted.
  const odd = { query: { pages: { 1: { ...page(1, 'File:A.png', 'image/png', 'CC BY 4.0'), imageinfo: [{ ...page(1, 'File:A.png', 'image/png', 'CC BY 4.0').imageinfo[0], thumburl: 'https://evil.example/a.png' }] } } } };
  assert.deepEqual(parseCommons(odd), []);
});

test('the search asks for files with licence data, without a key', () => {
  const url = new URL(commonsSearchUrl('Ohm law circuit'));
  assert.equal(url.origin, 'https://commons.wikimedia.org');
  assert.equal(url.searchParams.get('origin'), '*');
  assert.equal(url.searchParams.get('gsrnamespace'), '6');
  assert.match(url.searchParams.get('iiprop') ?? '', /extmetadata/);
  assert.match(url.searchParams.get('gsrsearch') ?? '', /^Ohm law circuit /);
});

test('a failed search throws so the picker can say so', async () => {
  const failing = (async () => new Response('', { status: 503 })) as typeof fetch;
  await assert.rejects(searchCommons('x', failing));
  const ok = (async () => new Response(JSON.stringify(answer), { status: 200 })) as typeof fetch;
  assert.equal((await searchCommons('x', ok)).length, 4);
});

test('credits are cleaned up when read back', () => {
  assert.equal(plainText('<b>A</b>&nbsp;&quot;B&quot;'), 'A "B"');
  assert.deepEqual(normalizeCredit({ source: 'https://c.org/f', licence: 'CC0', author: '', licenceUrl: 'javascript:x' }), { source: 'https://c.org/f', licence: 'CC0' });
  assert.equal(normalizeCredit({ source: 'http://c.org/f', licence: 'CC0' }), undefined);
  assert.equal(normalizeCredit({ source: 'https://c.org/f' }), undefined);
});

// Trimmed from a real answer of the Commons API (December 2026): scaled copies now come from
// thumb.wikimedia.org, small originals straight from upload.wikimedia.org.
const realAnswer = {
  "query": {
    "pages": {
      "0": {
        "title": "File:Chloroplast-drawing-lv.svg",
        "index": 10,
        "imageinfo": [
          {
            "thumburl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Chloroplast-drawing-lv.svg/960px-Chloroplast-drawing-lv.svg.png?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
            "url": "https://upload.wikimedia.org/wikipedia/commons/9/9c/Chloroplast-drawing-lv.svg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original",
            "descriptionurl": "https://commons.wikimedia.org/wiki/File:Chloroplast-drawing-lv.svg",
            "mime": "image/svg+xml",
            "extmetadata": {
              "LicenseShortName": {
                "value": "CC BY-SA 4.0"
              },
              "LicenseUrl": {
                "value": "https://creativecommons.org/licenses/by-sa/4.0"
              },
              "Artist": {
                "value": "<a href=\"//commons.wikimedia.org/wiki/User:Zirnekl%C4%ABtis\" title=\"User:Zirneklītis\">Kārlis Kalviškis</a>"
              }
            }
          }
        ]
      },
      "1": {
        "title": "File:Plagiomnium affine laminazellen.jpeg",
        "index": 3,
        "imageinfo": [
          {
            "thumburl": "https://upload.wikimedia.org/wikipedia/commons/4/49/Plagiomnium_affine_laminazellen.jpeg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
            "url": "https://upload.wikimedia.org/wikipedia/commons/4/49/Plagiomnium_affine_laminazellen.jpeg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=original",
            "descriptionurl": "https://commons.wikimedia.org/wiki/File:Plagiomnium_affine_laminazellen.jpeg",
            "mime": "image/jpeg",
            "extmetadata": {
              "LicenseShortName": {
                "value": "CC BY-SA 3.0"
              },
              "LicenseUrl": {
                "value": "http://creativecommons.org/licenses/by-sa/3.0/"
              },
              "Artist": {
                "value": "Kristian Peters -- <a href=\"//commons.wikimedia.org/wiki/User:Fabelfroh\" title=\"User:Fabelfroh\">Fabelfroh</a>"
              }
            }
          }
        ]
      }
    }
  }
};

test('a real Commons answer gives pictures from both hosts, with picker thumbnails in an allowed width', () => {
  const pictures = parseCommons(realAnswer);
  assert.equal(pictures.length, 2);
  const scaled = pictures.find((p) => p.url.startsWith('https://thumb.wikimedia.org/'));
  const original = pictures.find((p) => p.url.startsWith('https://upload.wikimedia.org/'));
  assert.match(scaled?.url ?? '', /\/960px-/);
  assert.match(scaled?.thumb ?? '', /\/330px-/);
  assert.ok(original);
  for (const picture of pictures) {
    assert.match(picture.credit.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.ok(picture.credit.licence.length > 0);
    assert.doesNotMatch(picture.credit.author ?? '', /</, 'no HTML left in the author');
  }
});
