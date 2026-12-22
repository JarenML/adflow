/** «Tu página web» (Preparación): real screenshots of a public page, for the script and the montage. */
export const WEB_DIR = 'web';
export const WEB_INFO = 'pagina.json';
/** Screens of the phone view that are captured at most, from the top of the page. */
export const MAX_WEB_SHOTS = 8;

export interface WebShot {
  /** Relative to the episode folder: "web/01.png". */
  file: string;
  /** The headings that can be read on it. */
  headings: string[];
}
export interface WebPage {
  url: string;
  title: string;
  at: string;
  shots: WebShot[];
}
/** What the window shows: the page with a local URL per screenshot. */
export type WebPageView = Omit<WebPage, 'shots'> & { shots: (WebShot & { src: string })[] };

/** Pure: the address as typed ("robles.ai") as a full http(s) URL, or null when it is not one. */
export function pageUrl(typed: string): string | null {
  const t = typed.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/:]+:\d/.test(t) ? t : `https://${t}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    return u.hostname.includes('.') || u.hostname === 'localhost' ? u.href : null;
  } catch {
    return null;
  }
}

/** Pure: where each screenshot starts, from the top; the last one is flush with the bottom of the page. */
export function shotOffsets(pageHeight: number, screen: number, max = MAX_WEB_SHOTS): number[] {
  const last = Math.max(0, Math.round(pageHeight - screen));
  const out: number[] = [];
  for (let y = 0; out.length < max; y += screen) {
    const at = Math.min(y, last);
    // A sliver that repeats almost everything of the one before is not worth a screenshot.
    if (out.length && at - out[out.length - 1] < screen * 0.25) break;
    out.push(at);
    if (at === last) break;
  }
  return out;
}
