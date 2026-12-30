// anuncio.md: what Claude writes in the publishing step. A headline, one post per network written for
// that network (composeCaptions) and, for LinkedIn and Facebook, the first comment that carries the link
// (composeComments). The links are never Claude's: it writes [ENLACE] and AdFlow puts the right one,
// per network (fillLinks). The texts go to the team's panel, which publishes each in its network.
import type { AdLinkData } from './brief';

export const NETWORKS = ['instagram', 'tiktok', 'facebook', 'linkedin'] as const;
export type Network = (typeof NETWORKS)[number];
export type Captions = Partial<Record<Network, string>>;

/** Where the link goes: in the profile (not clickable in the post) or in the first comment. */
export type LinkPlacement = 'bio' | 'comment';

/**
 * What each network rewards (research of Dec 2026; see the brain prompt). No two share a text:
 * Instagram and TikTok are the closest (search-driven, the link cannot be clicked) and LinkedIn and
 * Facebook cut the reach of posts with a link, so it goes in the first comment.
 */
export const NETWORK_INFO: Record<Network, { label: string; max: number; link: LinkPlacement; hashtags: string; emojis: string }> = {
  instagram: { label: 'Instagram', max: 2200, link: 'bio', hashtags: '3–5', emojis: '2–4' },
  tiktok: { label: 'TikTok', max: 2200, link: 'bio', hashtags: '3–5', emojis: '1–2' },
  facebook: { label: 'Facebook', max: 5000, link: 'comment', hashtags: '1–3', emojis: '1–3' },
  linkedin: { label: 'LinkedIn', max: 3000, link: 'comment', hashtags: '3', emojis: '0–3' },
};

/** The networks whose link goes in the first comment. */
export const COMMENT_NETWORKS = NETWORKS.filter((n) => NETWORK_INFO[n].link === 'comment');

/** The placeholder Claude writes where the link goes. */
export const LINK_TOKEN = '[ENLACE]';

/**
 * The landing link for a network: robles.ai/get-started with the variant, the business type and the
 * UTMs that tell the panel which network and which video brought the visit.
 */
export function adLink(network: Network, d: AdLinkData): string {
  if (d.web === null) return '';
  if (d.web) {
    const u = new URL(d.web);
    for (const [k, v] of [['utm_source', network], ['utm_medium', 'social'], ['utm_campaign', 'videos-redes'], ['utm_content', d.utmContent]]) u.searchParams.set(k, v);
    return u.href;
  }
  const q = new URLSearchParams({ lang: 'es' });
  const page = d.variant || !d.demo ? '/get-started' : d.demo;
  if (d.variant) q.set('s', d.variant);
  if (d.industry) q.set('i', d.industry);
  q.set('utm_source', network);
  q.set('utm_medium', 'social');
  q.set('utm_campaign', 'videos-redes');
  q.set('utm_content', d.utmContent);
  return `https://robles.ai${page}?${q}`;
}

const sectionKey = (network: Network) => network;
const commentKey = (network: Network) => `${network} · primer comentario`;

/** Splits anuncio.md into its "# Section" blocks (keys in lower case). */
export function adCopySections(md: string): Record<string, string> {
  const out: Record<string, string> = {};
  let key = '';
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    const h = /^#\s+(.+)$/.exec(line);
    if (h) {
      key = h[1].trim().toLowerCase();
      out[key] = '';
    } else if (key) out[key] += `${line}\n`;
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim();
  return out;
}

/** Any link to robles.ai's landing Claude may have written, so it is replaced by the right one. */
const LANDING_URL = /https?:\/\/(?:www\.)?robles\.ai\/(?:get-started|try-[a-z-]+)[^\s)»"']*/gi;

/**
 * Pure: puts in every network's text and comment its own link (replacing [ENLACE] and any landing
 * link Claude wrote), and lists the links in «# Enlaces». The rest of anuncio.md is kept.
 */
export function fillLinks(md: string, d: AdLinkData): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let net: Network | null = null;
  let skipping = false;
  for (const line of lines) {
    const h = /^#\s+(.+)$/.exec(line);
    if (h) {
      const key = h[1].trim().toLowerCase();
      // The list is rebuilt below.
      skipping = key === 'enlaces';
      if (skipping) continue;
      net = NETWORKS.find((n) => key === sectionKey(n) || key === commentKey(n)) ?? null;
      out.push(line);
      continue;
    }
    if (skipping) continue;
    out.push(net ? line.split(LINK_TOKEN).join(adLink(net, d)).replace(LANDING_URL, adLink(net, d)) : line);
  }
  while (out.length && !out[out.length - 1].trim()) out.pop();
  if (d.web === null) return `${out.join('\n')}\n`;
  const list = NETWORKS.map((n) => `- ${NETWORK_INFO[n].label}: ${adLink(n, d)}`).join('\n');
  return `${out.join('\n')}\n\n# Enlaces\n${list}\n`;
}

/**
 * The post of each network («# Instagram», «# TikTok»…). An anuncio.md written before the texts per
 * network («# Texto del anuncio») gives every network the same one: the text, the link and the hashtags.
 */
export function composeCaptions(md: string): Captions {
  const s = adCopySections(md);
  const out: Captions = {};
  for (const n of NETWORKS) if (s[sectionKey(n)]) out[n] = s[sectionKey(n)];
  if (Object.keys(out).length) return out;
  const text = (s['texto del anuncio'] ?? '').trim();
  if (!text) return {};
  const one = [text, s['enlace'] ?? '', s['hashtags'] ?? ''].map((x) => x.trim()).filter(Boolean).join('\n\n');
  return Object.fromEntries(NETWORKS.map((n) => [n, one])) as Captions;
}

/** The first comment of the networks whose link goes there (LinkedIn, Facebook). */
export function composeComments(md: string): Captions {
  const s = adCopySections(md);
  const out: Captions = {};
  for (const n of COMMENT_NETWORKS) if (s[commentKey(n)]) out[n] = s[commentKey(n)];
  return out;
}

/** The networks whose text is over their limit. */
export const tooLong = (c: Captions): Network[] => NETWORKS.filter((n) => (c[n]?.length ?? 0) > NETWORK_INFO[n].max);

/** Every network has its text: the panel (and a delivery) needs the four. */
export const allTexts = (c: Captions) => NETWORKS.every((n) => c[n]?.trim());

/** The hashtags a text carries (to show them apart). */
export const hashtagsOf = (text: string): string[] => text.match(/#[\p{L}\p{N}_]+/gu) ?? [];

/** A placeholder left without its link (fillLinks did not run). */
export const hasLinkToken = (c: Captions) => NETWORKS.some((n) => c[n]?.includes(LINK_TOKEN));
