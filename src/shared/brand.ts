// The person's own brand, for the playbook AdFlow brings (src/playbook-base). Everything is optional: what is
// missing does not appear in the videos.
export interface Brand {
  name?: string;
  /** Its web, as typed. */
  web?: string;
  /** What it does and for whom. */
  about?: string;
  /** Closing phrase, on screen and in the narrator's voice. */
  phrase?: string;
  color1?: string;
  color2?: string;
  mascotName?: string;
  mascotLook?: string;
  /** Its own rules, which win over the base ones. */
  rules?: string;
}
export const BRAND_COLORS = { color1: '#334155', color2: '#38bdf8' };

/** The brand with its files, as Ajustes shows it. */
export interface BrandView {
  /** null: no playbook of one's own yet. */
  brand: Brand | null;
  /** It is the playbook in use (not the team's). */
  active: boolean;
  logo?: string;
  mascot?: string;
}
export type BrandImage = 'logo' | 'mascota';

/** Pure: the web as an https address, or null when there is none (or it is not one). */
export function brandUrl(web?: string): URL | null {
  if (!web?.trim()) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(web.trim()) ? web.trim() : `https://${web.trim()}`);
    return u.hostname.includes('.') ? u : null;
  } catch {
    return null;
  }
}
/** Pure: the web as it is read on screen («tienda.com/pan»). */
export const brandWeb = (web?: string) => {
  const u = brandUrl(web);
  return u ? `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}` : '';
};
