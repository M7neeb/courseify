// Pictures from Wikimedia Commons for image blocks that only have a search term. The search runs in
// the browser against the public API: no key, no cost, and only when the learner asks for it. Only
// freely licensed pictures are offered, each with the credit its licence asks for.

import type { ImageCredit } from './types.ts';

export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

export interface CommonsPicture {
  /** A thumbnail sized for a lesson column. */
  url: string;
  /** A small thumbnail for the picker grid. */
  thumb: string;
  title: string;
  credit: ImageCredit;
}

/** The search address: files only, with a thumbnail and the licence data in the same answer. */
export function commonsSearchUrl(term: string, width = 960, limit = 12): string {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrsearch: `${term.trim()} filetype:bitmap|drawing`,
    gsrnamespace: '6',
    gsrlimit: String(limit),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime',
    iiurlwidth: String(width)
  });
  return `${COMMONS_API}?${params.toString()}`;
}

const PICTURE_TYPES = /^image\/(png|jpeg|gif|webp|svg\+xml)$/;
// Commons serves files from upload.wikimedia.org and scaled copies from thumb.wikimedia.org.
export const PICTURE_HOST = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;
// Thumbnails come only in fixed widths (250, 330, 500, 960, ...); any other width is refused.
const PICKER_WIDTH = 330;
// Free licences only: Creative Commons (any version), CC0 and the public domain. "Fair use" and
// unclear files are left out.
const FREE_LICENCE = /^(cc0|cc[ -]by(?:[ -]sa)?(?:[ -]\d(?:\.\d)?)?|public domain|pd\b|pdm)/i;

/** Text from the HTML fragments Commons returns, without tags, entities folded, spaces collapsed. */
export function plainText(html: unknown): string {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function meta(ext: Record<string, { value?: unknown }> | undefined, key: string): string {
  return plainText(ext?.[key]?.value);
}

/** The pictures of a search answer that may be shown, in search order. Anything odd is skipped. */
export function parseCommons(data: unknown): CommonsPicture[] {
  const pages = (data as { query?: { pages?: Record<string, unknown> } } | null)?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];
  const list = Object.values(pages) as { index?: number; title?: string; imageinfo?: Record<string, unknown>[] }[];
  list.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: CommonsPicture[] = [];
  for (const page of list) {
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = typeof info.mime === 'string' ? info.mime : '';
    const url = typeof info.thumburl === 'string' ? info.thumburl : '';
    const source = typeof info.descriptionurl === 'string' ? info.descriptionurl : '';
    if (!PICTURE_TYPES.test(mime) || !PICTURE_HOST.test(url) || !/^https:\/\//.test(source)) continue;
    const ext = info.extmetadata as Record<string, { value?: unknown }> | undefined;
    const licence = meta(ext, 'LicenseShortName');
    if (!FREE_LICENCE.test(licence)) continue;
    const licenceUrl = meta(ext, 'LicenseUrl');
    const author = meta(ext, 'Artist') || meta(ext, 'Credit');
    const title = (page.title ?? '').replace(/^File:/, '').replace(/\.[a-z0-9]+$/i, '');
    out.push({
      url,
      thumb: url.replace(/\/(\d+)px-/, `/${PICKER_WIDTH}px-`),
      title,
      credit: {
        source,
        licence,
        ...(/^https?:\/\//.test(licenceUrl) ? { licenceUrl } : {}),
        ...(author ? { author: author.slice(0, 120) } : {})
      }
    });
  }
  return out;
}

/** Looks pictures up on Commons. Throws when the network or Commons fails, so the caller can say so. */
export async function searchCommons(term: string, fetchImpl: typeof fetch = fetch): Promise<CommonsPicture[]> {
  const response = await fetchImpl(commonsSearchUrl(term));
  if (!response.ok) throw new Error(`Commons answered ${response.status}`);
  return parseCommons(await response.json());
}

/** A credit line as the licence asks for it: author, licence and where the picture comes from. */
export function creditParts(credit: ImageCredit): { author: string; licence: string; licenceUrl?: string; source: string } {
  return { author: credit.author ?? '', licence: credit.licence, licenceUrl: credit.licenceUrl, source: credit.source };
}

/** Normalises a saved credit; anything without a licence and a source link is dropped. */
export function normalizeCredit(raw: unknown): ImageCredit | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.licence !== 'string' || r.licence.trim() === '' || typeof r.source !== 'string' || !/^https:\/\//.test(r.source)) return undefined;
  const out: ImageCredit = { source: r.source, licence: r.licence };
  if (typeof r.licenceUrl === 'string' && /^https?:\/\//.test(r.licenceUrl)) out.licenceUrl = r.licenceUrl;
  if (typeof r.author === 'string' && r.author.trim() !== '') out.author = r.author;
  return out;
}
