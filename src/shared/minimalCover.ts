// Minimalist miniaturas: composed from the episode's own material, with no AI-drawn image.
// Claude writes miniaturas/minimalista.json (texts, the person's images, the product screen); AdFlow lays
// out 2 variations per format (9:16 and 4:5) as HTML and renders each to a JPEG.
//
// The design, top to bottom: a small brand logo; the title (heavy sans, white, with its key part in the
// accent color, 3 lines at most); the person, with the face just below the title (where the photo does not
// reach, the same photo blurred and dark); the product screen in a rounded frame with an accent glow, with
// an optional brand sticker standing on it; the closing in two lines (the second in the accent color) and a
// grey line. Dark gradients at the top and the bottom keep the text readable.
//
// Rules: the person comes from clean material (scene images, raw clips), never from the edited final video
// (its captions would show up); the sticker never goes over the title; the 4:5 is composed again with the same pieces, not cut
// from the 9:16.
import { z } from 'zod';
import type { VideoFormat } from './finalVideo';
import { COVERS_DIR } from './covers';

export const MINIMAL_DIR = `${COVERS_DIR}/minimalista`;
export const MINIMAL_PLAN = `${COVERS_DIR}/minimalista.json`;
export const MINIMAL_VARIANTS = ['A', 'B'] as const;
export type MinimalVariant = (typeof MINIMAL_VARIANTS)[number];
export const minimalFile = (f: VideoFormat, v: MinimalVariant) => `${MINIMAL_DIR}/miniatura-${f}-${v}.jpg`;

export const MINIMAL_VARIANT_LABEL: Record<MinimalVariant, string> = {
  A: 'Pregunta',
  B: 'Resultado',
};

export const DEFAULT_ACCENT = '#22D3EE';

/** A picture: an image, or a second of a video; with an optional crop [x, y, width, height] in pixels. */
const pictureSchema = z
  .object({
    imagen: z.string().min(1).optional(),
    video: z.string().min(1).optional(),
    t: z.number().min(0).optional(),
    recorte: z.tuple([z.number().min(0), z.number().min(0), z.number().positive(), z.number().positive()]).optional(),
  })
  .refine((p) => Boolean(p.imagen) !== Boolean(p.video), { message: 'usa "imagen" o "video" (uno de los dos)' })
  .refine((p) => !p.video || p.t !== undefined, { message: 'con "video" hace falta "t" (el segundo)' });

export const minimalPlanSchema = z.object({
  texto: z.object({
    /** The hook (question or problem), ≈ 6–9 words: the title of A and C. */
    gancho: z.string().min(1),
    /** The final part of the hook that goes in the accent color (exactly as written in the hook). */
    destacado: z.string().default(''),
    /** The result in two parts, the second between asterisks: «Pide a tiempo. *Ni te falta ni te sobra.*». */
    cierre: z.string().min(1),
    /** The closing of B and D, in two lines. */
    cta: z.tuple([z.string().min(1), z.string().min(1)]),
    /** The grey line under the closing (the demo or product, and where to try it). */
    subtitulo: z.string().default(''),
  }),
  /** One or two images of the person; with two, each variation uses one. */
  personas: z
    .array(
      pictureSchema.and(
        z.object({
          /** Where the face is, as fractions of the image (center and width); null: no clear face. */
          cara: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), ancho: z.number().gt(0).max(1) }).nullable().default(null),
        }),
      ),
    )
    .min(1)
    .max(2),
  /** The product or demo screen: what says what the video is about. null: none. */
  pantalla: pictureSchema.nullable().default(null),
  /** The brand logo (top left). null: the brand name as text, or nothing. */
  logo: z.string().nullable().default(null),
  marca: z.string().default(''),
  /** A brand character with a transparent background, standing on the screen. null: none. */
  sticker: z.string().nullable().default(null),
  acento: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default(DEFAULT_ACCENT),
});
export type MinimalPlan = z.infer<typeof minimalPlanSchema>;
export type MinimalPicture = z.infer<typeof pictureSchema>;

/** «Pide a tiempo. *Ni te falta ni te sobra.*» → ['Pide a tiempo.', 'Ni te falta ni te sobra.']. */
export function splitClosing(text: string): [string, string] {
  const m = /^(.*?)\s*\*(.+)\*\s*$/s.exec(text.trim());
  return m ? [m[1].trim(), m[2].trim()] : [text.trim(), ''];
}

/** The text in white and, from the highlighted part on, in the accent color. */
export function splitTitle(text: string, highlight: string): { pre: string; hl: string } {
  const i = highlight ? text.toLowerCase().indexOf(highlight.toLowerCase()) : -1;
  const [pre, hl] = i < 0 ? [text.trim(), ''] : [text.slice(0, i).trim(), text.slice(i).trim()];
  return pre ? { pre, hl } : { pre: hl, hl: '' };
}

export interface VariantSpec {
  variant: MinimalVariant;
  title: { pre: string; hl: string };
  bottom: [string, string];
  /** Index into plan.personas. */
  persona: number;
}

/** The 2 variations: A the hook with the closing; B the closing as title with the call to action. */
export function variantSpecs(plan: MinimalPlan): VariantSpec[] {
  const [c1, c2] = splitClosing(plan.texto.cierre);
  const question = splitTitle(plan.texto.gancho, plan.texto.destacado);
  const result = splitTitle(`${c1} ${c2}`.trim(), c2);
  const n = plan.personas.length;
  const rows: [MinimalVariant, VariantSpec['title'], [string, string], number][] = [
    ['A', question, [c1, c2], 0],
    ['B', result, plan.texto.cta, 1],
  ];
  return rows.map(([variant, title, bottom, k]) => ({ variant, title, bottom, persona: k % n }));
}

/** Heights of the design per format: logo, title, bottom shade, screen base, closing, face width and its distance to the title. */
export const MINIMAL_LAYOUT: Record<VideoFormat, { W: number; H: number; L: number; T: number; SH: number; SB: number; BT: number; face: number; dy: number }> = {
  '9x16': { W: 1080, H: 1920, L: 200, T: 300, SH: 1380, SB: 1470, BT: 1490, face: 280, dy: 330 },
  '4x5': { W: 1080, H: 1350, L: 70, T: 170, SH: 880, SB: 1000, BT: 1020, face: 230, dy: 270 },
};

/** What one miniatura needs, with every picture already a URL the page can load. */
export interface MinimalCoverInput {
  format: VideoFormat;
  spec: VariantSpec;
  subtitle: string;
  accent: string;
  persona: { src: string; cara: { x: number; y: number; ancho: number } | null };
  screen: string | null;
  sticker: string | null;
  logo: string | null;
  brand: string;
}

/**
 * The page that lays out one miniatura. Its script measures the text and places every piece; it exposes
 * `window.__layout`, a promise of `{ ok, error? }` once everything is in place, for the capture.
 */
export function minimalCoverHtml(input: MinimalCoverInput): string {
  const Y = MINIMAL_LAYOUT[input.format];
  const data = JSON.stringify({ Y, ...input }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:#080e1c;overflow:hidden}
#s{position:relative;width:${Y.W}px;height:${Y.H}px;overflow:hidden;background:#080e1c}
#s *{position:absolute;box-sizing:border-box;margin:0}
.t{white-space:nowrap}
</style></head><body><div id="s"></div><script>
const D = ${data};
${LAYOUT_SCRIPT}
</script></body></html>`;
}

// Runs in the page. Kept as plain JavaScript (no build step) and free of `<` inside strings that matter.
const LAYOUT_SCRIPT = String.raw`
const { Y, spec, persona } = D;
const W = Y.W, H = Y.H, BG = '8,14,28';
const BLACK = '"Segoe UI Black","Segoe UI","Arial Black",Arial,sans-serif';
const SEMI = '"Segoe UI Semibold","Segoe UI",Arial,sans-serif';
const hex = D.accent.replace('#', '');
const ACC = '#' + hex, ACC_RGB = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
const stage = document.getElementById('s');
const ctx = document.createElement('canvas').getContext('2d');
const width = (t, size, weight = 900, fam = BLACK) => { ctx.font = weight + ' ' + size + 'px ' + fam; return ctx.measureText(t).width; };
const el = (tag, style, parent = stage) => { const e = document.createElement(tag); Object.assign(e.style, style); parent.appendChild(e); return e; };
const px = (n) => Math.round(n) + 'px';
const load = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('No se pudo abrir ' + decodeURIComponent(src))); i.src = src; });

function wrap(text, size, maxw) {
  const lines = []; let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = (cur + ' ' + w).trim();
    if (width(t, size) <= maxw || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  return cur ? [...lines, cur] : lines;
}

// The title: first each part on a line of its own; if not, wrapped, shrinking until it fits in 3 lines.
function title(pre, hl) {
  for (let s = 112; s > 82; s -= 4) if (hl && width(pre, s) <= 920 && width(hl, s) <= 920) return { size: s, lines: [[pre, '#fff'], [hl, ACC]] };
  let best;
  for (let s = 112; s > 70; s -= 4) {
    best = { size: s, lines: [...wrap(pre, s, 920).map((l) => [l, '#fff']), ...wrap(hl, s, 920).map((l) => [l, ACC])] };
    if (best.lines.length <= 3) break;
  }
  return best;
}

function fit(text, size, maxw, min, weight = 900, fam = BLACK) {
  while (size > min && width(text, size, weight, fam) > maxw) size -= 2;
  return size;
}

const shade = (top, bottom, alpha, up) => el('div', { left: 0, top: px(top), width: px(W), height: px(Math.max(0, bottom - top)),
  background: 'linear-gradient(to bottom, rgba(' + BG + ',' + (up ? alpha : 0) + '), rgba(' + BG + ',' + (up ? 0 : alpha) + '))' });

window.__layout = (async () => {
  try {
    await document.fonts.ready;
    const [P, SC, ST, LG] = await Promise.all([load(persona.src), D.screen ? load(D.screen) : null, D.sticker ? load(D.sticker) : null, D.logo ? load(D.logo) : null]);
    const t = title(spec.title.pre, spec.title.hl);
    const lh = Math.round(t.size * 1.1);
    const tb = Y.T + lh * t.lines.length; // where the title ends

    // The person: the face on the left just below the title; without a face, full width under the title.
    const iw = P.naturalWidth, ih = P.naturalHeight, c = persona.cara;
    let s, ox, oy;
    if (c) {
      s = Y.face / (c.ancho * iw);
      ox = 330 - c.x * iw * s;
      oy = tb + Y.dy - c.y * ih * s;
    } else {
      s = W / iw; ox = 0; oy = tb - 90;
    }
    el('div', { inset: '-120px', backgroundImage: 'url("' + P.src + '")', backgroundSize: 'cover', backgroundPosition: '50% 30%', filter: 'blur(40px) brightness(0.55)' });
    const fw = iw * s, fh = ih * s, masks = [];
    if (ox > 0) masks.push('linear-gradient(to right, transparent, #000 110px)');
    if (ox + fw < W) masks.push('linear-gradient(to left, transparent, #000 110px)');
    if (oy > 0) masks.push('linear-gradient(to bottom, transparent, #000 110px)');
    const photo = el('div', { left: px(ox), top: px(oy), width: px(fw), height: px(fh), overflow: 'hidden' });
    if (masks.length) Object.assign(photo.style, { maskImage: masks.join(','), maskComposite: 'intersect', webkitMaskImage: masks.join(','), webkitMaskComposite: 'source-in' });
    el('img', { left: 0, top: 0, width: '100%', height: '100%' }, photo).src = P.src;

    shade(0, Math.min(H, tb + 260), 250 / 255, true);
    shade(0, tb + 60, 170 / 255, true);

    // Logo, or the brand name.
    if (LG) el('img', { left: '80px', top: px(Y.L), height: '56px', width: 'auto', maxWidth: '460px', objectFit: 'contain' }).src = LG.src;
    else if (D.brand) Object.assign(el('div', { left: '80px', top: px(Y.L), font: '900 40px ' + BLACK, lineHeight: '56px', color: '#fff' }, stage), { className: 't' }).textContent = D.brand;

    t.lines.forEach(([text, color], i) => {
      const d = el('div', { left: '80px', top: px(Y.T + i * lh), font: '900 ' + t.size + 'px ' + BLACK, lineHeight: px(lh), color });
      d.className = 't'; d.textContent = text;
    });

    // The screen and the sticker standing on it (the sticker never goes up into the title).
    const vertical = SC && SC.naturalHeight > SC.naturalWidth;
    const bw = vertical ? 300 : 440;
    const card = (maxH) => { const k = Math.min(bw / SC.naturalWidth, Math.max(60, maxH) / SC.naturalHeight, 2); return { w: SC.naturalWidth * k, h: SC.naturalHeight * k }; };
    let sc = SC ? card(vertical ? 520 : 330) : null;
    let st = null;
    if (ST) {
      const k = Math.min(300 / ST.naturalWidth, 300 / ST.naturalHeight);
      st = { w: ST.naturalWidth * k, h: ST.naturalHeight * k };
      const cardTop = sc ? Y.SB - sc.h - 28 : Y.SB + 40;
      st.y = cardTop - st.h - 10;
      if (st.y < tb + 30) {
        st.y = tb + 30;
        if (sc) sc = card(Y.SB - (st.y + st.h - 50) - 28);
      }
      st.x = W - st.w - 50;
    }
    shade(Y.SH, H, 245 / 255, false);
    if (sc) {
      const cw = sc.w + 28, ch = sc.h + 28;
      const box = el('div', { left: px(W - 60 - cw), top: px(Y.SB - ch), width: px(cw), height: px(ch), borderRadius: '28px',
        background: 'rgb(10,16,30)', boxShadow: '0 0 46px 8px rgba(' + ACC_RGB + ',0.62)' });
      el('img', { left: '14px', top: '14px', width: px(sc.w), height: px(sc.h), borderRadius: '18px' }, box).src = SC.src;
    }
    if (st) el('img', { left: px(st.x), top: px(st.y), width: px(st.w), height: px(st.h) }).src = ST.src;

    // The closing in two lines (the second in the accent color) and the grey line.
    const [b1, b2] = spec.bottom;
    const size = fit(b1.length >= b2.length ? b1 : b2, 64, 920, 40);
    const line = (text, top, font, color) => { if (!text) return; const d = el('div', { left: '80px', top: px(top), font, lineHeight: 1.2, color }); d.className = 't'; d.textContent = text; };
    line(b1, Y.BT, '900 ' + size + 'px ' + BLACK, '#fff');
    line(b2, Y.BT + size * 1.17, '900 ' + size + 'px ' + BLACK, ACC);
    line(D.subtitle, Y.BT + size * 2.34 + 10, '600 ' + fit(D.subtitle, 38, 920, 28, 600, SEMI) + 'px ' + SEMI, 'rgb(190,205,225)');

    await Promise.all([...stage.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
})();
`;

/** Pure: what is wrong with a plan beyond its shape (files that are not there). */
export function minimalPlanProblems(plan: MinimalPlan, exists: (rel: string) => boolean): string[] {
  const out: string[] = [];
  const pic = (label: string, p: MinimalPicture) => {
    const f = p.imagen ?? p.video;
    if (f && !exists(f)) out.push(`${label}: no existe ${f}`);
  };
  plan.personas.forEach((p, i) => pic(`personas[${i}]`, p));
  if (plan.pantalla) pic('pantalla', plan.pantalla);
  if (plan.logo && !exists(plan.logo)) out.push(`logo: no existe ${plan.logo}`);
  if (plan.sticker && !exists(plan.sticker)) out.push(`sticker: no existe ${plan.sticker}`);
  if (plan.texto.destacado && !plan.texto.gancho.toLowerCase().includes(plan.texto.destacado.toLowerCase()))
    out.push('texto.destacado tiene que ser un trozo exacto de texto.gancho');
  return out;
}
