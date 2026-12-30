import React, { createContext, useContext } from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import marca from './marca.json';

export const W = 720;
export const H = 1280;
export const FPS = 24;
export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
/** The brand, written by AdFlow from Ajustes → Playbook on every render. Anything empty is not shown. */
export const MARCA: { nombre: string; web: string; frase: string; color1: string; color2: string; logo: boolean; mascota: boolean } = marca;
export const BRAND = `linear-gradient(135deg, ${MARCA.color1}, ${MARCA.color2})`;
/** Accent colour: the active word of the subtitles and what is highlighted. */
export const CYAN = MARCA.color2;

// AI images resized to 1080x1920 (9:16); this maps source pixels onto the frame.
export const SRC_W = 1080;
export const SRC_H = 1920;

export const mulberry32 = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t + 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export type View = { focusX: number; focusY: number; showWidth: number };

/** Where a source pixel lands on the 720x1280 frame for a given view and zoom. */
export const project = (v: View, zoom: number, sx: number, sy: number) => {
  const s = (W / v.showWidth) * zoom;
  return { x: W / 2 + (sx - v.focusX) * s, y: H / 2 + (sy - v.focusY) * s, s };
};

/** The four corners of a screen in the photo (source px): top left, top right, bottom right, bottom left. */
export type Quad = [[number, number], [number, number], [number, number], [number, number]];

/** CSS matrix3d that warps a w×h box onto a quad (perspective, corner to corner). */
export const quadMatrix = (w: number, h: number, q: Quad): string => {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const k = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3;
  const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  return `matrix3d(${[a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1].join(',')})`;
};

/**
 * An interface inside a screen of the photo (monitor, phone, TV): lay it out in a w×h box and it is
 * warped onto the screen's four measured corners, follows the camera of the Still and never spills
 * over the bezel. Use it inside <Still>{(v, z) => <EnPantalla v={v} zoom={z} quad={…} …/>}</Still>.
 */
export const EnPantalla: React.FC<{ v: View; zoom: number; quad: Quad; w: number; h: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ v, zoom, quad, w, h, style, children }) => {
  const q = quad.map(([x, y]) => {
    const p = project(v, zoom, x, y);
    return [p.x, p.y];
  }) as Quad;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, overflow: 'hidden', transformOrigin: '0 0', transform: quadMatrix(w, h, q), ...style }}>
      {children}
    </div>
  );
};

/** Still image with a slow push-in (and optional pan between two views), blurred fill behind. */
export const Still: React.FC<{ src: string; from: View; to?: View; zoomTo?: number; children?: (v: View, zoom: number) => React.ReactNode }> = ({ src, from, to, zoomTo = 1.08, children }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: 'clamp' });
  const ease = t * t * (3 - 2 * t);
  const end = to ?? from;
  const v: View = {
    focusX: from.focusX + (end.focusX - from.focusX) * ease,
    focusY: from.focusY + (end.focusY - from.focusY) * ease,
    showWidth: from.showWidth + (end.showWidth - from.showWidth) * ease,
  };
  const zoom = 1 + (zoomTo - 1) * t;
  const tl = project(v, zoom, 0, 0);
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b1530', overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px) brightness(0.6)', transform: 'scale(1.15)' }} />
      <Img src={staticFile(src)} style={{ position: 'absolute', left: tl.x, top: tl.y, width: SRC_W * tl.s, height: SRC_H * tl.s }} />
      {children?.(v, zoom)}
    </AbsoluteFill>
  );
};

// ── Two formats from one timeline ─────────────────────────────────────────────────────────────
// Every scene is laid out on the 720×1280 (9:16) stage. «Video» shows all of it (1080×1920: Reels,
// Stories, TikTok); «Feed» shows a 720×900 window of it (1080×1350, 4:5: Instagram, Facebook and
// LinkedIn feeds). By default the window covers the safe zone (y 167 → 980), so anything placed
// there is seen in both; a scene can move the window with `feedY` in SCENES (Root.tsx).

export type Formato = '9x16' | '4x5';
export const FEED_H = 900;
/** Centre of the safe zone: where the 4:5 window looks unless a scene says otherwise. */
export const FEED_CENTER_Y = 573;

/** Top of the 4:5 window on the stage for a centre of interest (720×1280 px). */
export const feedOffset = (centerY = FEED_CENTER_Y) => Math.min(Math.max(centerY - FEED_H / 2, 0), H - FEED_H);

const StageCtx = createContext<{ formato: Formato; offset: number }>({ formato: '9x16', offset: 0 });
export const useStage = () => useContext(StageCtx);

/** The 720×1280 stage, seen whole (9:16) or through the 4:5 window that starts at `offset`. */
export const Stage: React.FC<{ formato: Formato; offset?: number; children: React.ReactNode }> = ({ formato, offset = feedOffset(), children }) => {
  const o = formato === '4x5' ? offset : 0;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <StageCtx.Provider value={{ formato, offset: o }}>
        <div style={{ position: 'absolute', left: 0, top: -o, width: W, height: H }}>{children}</div>
      </StageCtx.Provider>
    </AbsoluteFill>
  );
};

/** What the viewer sees, in stage px: all of it in 9:16, the window in 4:5. */
export const useVisible = () => {
  const { formato, offset } = useStage();
  return { top: offset, bottom: offset + (formato === '4x5' ? FEED_H : H) };
};

/**
 * A `top` (stage px) kept inside what the viewer sees: the same place in 9:16, and moved into the
 * window in 4:5 only when it would be cut. `height` is the element's height.
 */
export const useSafeTop = (top: number, height = 0, margin = 24) => {
  const v = useVisible();
  return Math.max(v.top + margin, Math.min(top, v.bottom - margin - height));
};

/** «Recreación» stamp: small, top left, y ≈ 180 at 720 (≈ 270 at 1080). */
export const Recreacion: React.FC = () => (
  <div style={{ position: 'absolute', left: 28, top: useSafeTop(172, 24), padding: '4px 10px', borderRadius: 6, background: 'rgba(11,21,48,0.55)', color: 'rgba(255,255,255,0.85)', fontFamily: FONT, fontSize: 13, fontWeight: 600, letterSpacing: 1 }}>
    Recreación
  </div>
);

/** Dark plate with white text, centered on x = 360, springing in. */
export const Plate: React.FC<{ text: string; top: number; delay?: number; color?: string; size?: number }> = ({ text, top, delay = 0, color = 'rgba(11,21,48,0.82)', size = 40 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - delay, fps, config: { damping: 14 } });
  const y = useSafeTop(top, size * 1.8);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, display: 'flex', justifyContent: 'center' }}>
      <div style={{ padding: '12px 26px', borderRadius: 18, background: color, color: 'white', fontFamily: FONT, fontWeight: 800, fontSize: size, opacity: s, transform: `scale(${0.7 + 0.3 * s})`, boxShadow: '0 10px 30px rgba(0,0,0,0.35)' }}>
        {text}
      </div>
    </div>
  );
};

/** Animated still (scenes that stay as images): slow push-in. `label` only names the scene. */
export const PendingClip: React.FC<{ src: string; view: View; label: string; children?: React.ReactNode }> = ({ src, view, label, children }) => (
  <AbsoluteFill>
    <Still src={src} from={view} zoomTo={1.06} />
    {children}
  </AbsoluteFill>
);

/** The brand's own logo, or nothing when the brand has none (never a made-up one). */
export const LogoIcon: React.FC<{ size: number; glow?: number }> = ({ size }) =>
  MARCA.logo ? <Img src={staticFile('marca/logo.png')} style={{ width: size, height: size, objectFit: 'contain', display: 'block' }} /> : null;

/** The logo at a height; without a logo, the brand's name; without a name, nothing. */
export const LogoFull: React.FC<{ height: number; on?: 'dark' | 'light'; style?: React.CSSProperties }> = ({ height, on = 'dark', style }) =>
  MARCA.logo ? (
    <Img src={staticFile('marca/logo.png')} style={{ height, width: 'auto', display: 'block', ...style }} />
  ) : MARCA.nombre ? (
    <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: Math.min(height * 0.8, (W * 0.8) / (MARCA.nombre.length * 0.62)), lineHeight: `${height}px`, color: on === 'dark' ? 'white' : '#0f172a', whiteSpace: 'nowrap', ...style }}>{MARCA.nombre}</div>
  ) : null;
