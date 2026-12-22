/**
 * Real archive photos for a scene (estilo Mural): found on Wikimedia Commons and only taken when they
 * are public domain or CC0, so the video can use them without asking. The credit is kept anyway.
 */
export interface ArchivePhoto {
  title: string;
  author: string;
  license: string;
  /** The photo's page on Commons, to check it. */
  source: string;
  /** Where to download it (at most 1600 px wide). */
  url: string;
}

/** Episode file with the credit of each archive photo, by image path ("images-9x16/01.png"). */
export const PHOTO_CREDITS = 'fotos-archivo.json';
export type PhotoCredits = Record<string, Omit<ArchivePhoto, 'url'> & { width: number; height: number }>;

export const commonsSearchUrl = (query: string) =>
  `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '40',
    gsrsearch: `${query} filetype:bitmap`,
    prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1600',
  })}`;

const plain = (html = '') => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

type Meta = Record<string, { value?: unknown } | undefined>;
interface Page { index?: number; title: string; imageinfo?: { url: string; thumburl?: string; descriptionurl: string; width: number; mime: string; extmetadata?: Meta }[] }

/** Pure: the usable photos of a Commons answer, best match first: free of rights, big enough, JPG or PNG. */
export function freePhotos(answer: unknown): ArchivePhoto[] {
  const pages = Object.values((answer as { query?: { pages?: Record<string, Page> } })?.query?.pages ?? {});
  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((p) => {
      const i = p.imageinfo?.[0];
      const text = (k: string) => plain(String(i?.extmetadata?.[k]?.value ?? ''));
      const license = text('LicenseShortName');
      if (!i || i.width < 800 || !/^image\/(jpeg|png)$/.test(i.mime) || !/^(public domain|cc0\b|pdm\b)/i.test(license)) return [];
      return [{ title: p.title.replace(/^File:/, '').replace(/\.\w+$/, ''), author: text('Artist').replace(/^unknown.*/i, '').slice(0, 120) || 'Autor desconocido', license, source: i.descriptionurl, url: i.thumburl ?? i.url }];
    });
}
