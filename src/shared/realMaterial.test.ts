import { expect, test } from 'vitest';
import { freePhotos } from './archivePhoto';
import { pageUrl, shotOffsets } from './webPage';

test('pageUrl: only public-looking http(s) addresses', () => {
  expect(pageUrl(' robles.ai/demo ')).toBe('https://robles.ai/demo');
  expect(pageUrl('http://localhost:3000')).toBe('http://localhost:3000/');
  expect(pageUrl('localhost:3000')).toBe('https://localhost:3000/');
  for (const bad of ['', 'hola', 'mi web.com', 'file:///C:/x.txt', 'javascript:alert(1)', 'https://user:pass@x.com']) expect(pageUrl(bad)).toBeNull();
});

test('shotOffsets: whole screens, the last one flush with the bottom, no slivers', () => {
  expect(shotOffsets(500, 768)).toEqual([0]);
  expect(shotOffsets(2000, 768)).toEqual([0, 768, 1232]);
  expect(shotOffsets(1600, 768)).toEqual([0, 768]);
  expect(shotOffsets(50_000, 768)).toHaveLength(8);
});

test('freePhotos: only public domain or CC0, big enough, in search order', () => {
  const page = (index: number, title: string, license: string, width = 2000, mime = 'image/jpeg') => ({
    index, title: `File:${title}.jpg`,
    imageinfo: [{ url: 'u', thumburl: `thumb-${title}`, descriptionurl: 'd', width, mime, extmetadata: { LicenseShortName: { value: license }, Artist: { value: '<b>Bain &amp; Co</b>' } } }],
  });
  const pages = [page(3, 'c', 'CC0'), page(1, 'a', 'CC BY-SA 4.0'), page(2, 'b', 'Public domain'), page(4, 'd', 'Public domain', 600), page(5, 'e', 'Public domain', 2000, 'image/tiff'), page(6, 'f', 'No restrictions')];
  const got = freePhotos({ query: { pages: Object.fromEntries(pages.map((p, i) => [i, p])) } });
  expect(got.map((p) => p.title)).toEqual(['b', 'c']);
  expect(got[0]).toMatchObject({ author: 'Bain & Co', url: 'thumb-b' });
  const anon = page(1, 'x', 'Public domain');
  anon.imageinfo[0].extmetadata.Artist.value = '<i>Unknown author</i> Unknown author or not provided';
  expect(freePhotos({ query: { pages: { a: anon } } })[0].author).toBe('Autor desconocido');
  expect(freePhotos({})).toEqual([]);
});
