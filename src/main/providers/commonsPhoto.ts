// Real archive photos, free of rights, from Wikimedia Commons (no key, no cost).
import fs from 'node:fs';
import path from 'node:path';
import { commonsSearchUrl, freePhotos, PHOTO_CREDITS, type PhotoCredits } from '@shared/archivePhoto';

// Generic on purpose: nothing about the team or the project goes in the request.
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; image-fetcher/1.0)' };
const get = (url: string, signal?: AbortSignal) => fetch(url, { headers: HEADERS, signal: AbortSignal.any([AbortSignal.timeout(45_000), ...(signal ? [signal] : [])]) });

export function readCredits(dir: string): PhotoCredits {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, PHOTO_CREDITS), 'utf8'));
  } catch {
    return {};
  }
}

export function saveCredit(dir: string, file: string, credit: PhotoCredits[string] | undefined): void {
  const all = readCredits(dir);
  if (!credit && !all[file]) return;
  if (credit) all[file] = credit;
  else delete all[file];
  fs.writeFileSync(path.join(dir, PHOTO_CREDITS), JSON.stringify(all, null, 2), 'utf8');
}

/** The search answer. When Commons is busy it says so inside a 200: it is asked again, twice. */
async function search(query: string, signal?: AbortSignal): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    const r = await get(commonsSearchUrl(query), signal);
    const body = r.ok ? ((await r.json()) as { error?: { code?: string } }) : undefined;
    if (body && !body.error) return body;
    if (attempt === 3) throw new Error(`Wikimedia Commons no pudo buscar ahora (${body?.error?.code ?? r.status})`);
    await new Promise((res) => setTimeout(res, attempt * 4000));
  }
}

/**
 * Saves at `file` the best photo for the search that the episode does not use yet (so «Regenerar» brings
 * another one). Null when there is none: the image is then drawn with its prompt.
 */
export async function archivePhoto(dir: string, file: string, query: string, signal?: AbortSignal): Promise<PhotoCredits[string] | null> {
  const answer = await search(query, signal);
  const used = new Set(Object.values(readCredits(dir)).map((c) => c.source));
  const photo = freePhotos(answer).find((p) => !used.has(p.source));
  if (!photo) return null;
  const img = await get(photo.url, signal);
  if (!img.ok) throw new Error(`Wikimedia Commons respondió ${img.status}`);
  const { nativeImage } = await import('electron');
  const pic = nativeImage.createFromBuffer(Buffer.from(await img.arrayBuffer()));
  if (pic.isEmpty()) throw new Error('la foto no se pudo leer');
  const abs = path.join(dir, file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, pic.toPNG());
  const { url: _url, ...credit } = photo;
  const saved = { ...credit, ...pic.getSize() };
  saveCredit(dir, file, saved);
  return saved;
}
