import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, H, MARCA, useSafeTop } from './common';

// The brand's colours: a dark mix of the main one behind, the second one for what is highlighted.
export const BG = `linear-gradient(160deg, color-mix(in srgb, ${MARCA.color1} 28%, #05070d) 0%, color-mix(in srgb, ${MARCA.color1} 55%, #05070d) 60%, ${MARCA.color1} 130%)`;
export const ACCENT = MARCA.color2;
export const INK = '#0f172a';
export const MUTED = '#64748b';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const useSpring = (at: number, damping = 14) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping } });
};

/** Keyframed value: [[frame, value], ...] with smooth easing between keys. */
export const keys = (frame: number, k: [number, number][]) =>
  interpolate(frame, k.map((x) => x[0]), k.map((x) => x[1]), { ...clamp, easing: (t) => t * t * (3 - 2 * t) });

/** 2D scene: blue background + a slow continuous push-in («live camera») so the frame never sits still. */
export const Scene: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const zoom = 1 + 0.06 * (frame / durationInFrames);
  const drift = Math.sin(frame * 0.05) * 4;
  const note = useSafeTop(H - 40, 14, 26);
  return (
  <AbsoluteFill style={{ background: BG, fontFamily: FONT, color: 'white', overflow: 'hidden' }}>
    <AbsoluteFill style={{ transform: `scale(${zoom}) translateY(${drift}px)`, transformOrigin: '50% 45%' }}>{children}</AbsoluteFill>
    <div style={{ position: 'absolute', left: 28, top: note, fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>Ejemplo ilustrativo · personajes ficticios</div>
  </AbsoluteFill>
  );
};

/** «1 · Enciende la cámara» pill, top left like the reference. */
export const StepChip: React.FC<{ text: string; at: number; top?: number }> = ({ text, at, top = 222 }) => {
  const s = useSpring(at);
  const y = useSafeTop(top, 34);
  return (
    <div style={{ position: 'absolute', left: 30, top: y, padding: '6px 14px', borderRadius: 999, background: ACCENT, color: 'white', fontSize: 17, fontWeight: 700, opacity: s, transform: `translateX(${(1 - s) * -30}px)`, boxShadow: '0 6px 18px rgba(14,165,233,0.45)' }}>
      {text}
    </div>
  );
};

/** Big centered title. */
export const Title: React.FC<{ text: string; at?: number; top?: number; size?: number }> = ({ text, at = 0, top = 210, size = 44 }) => {
  const s = useSpring(at);
  const y = useSafeTop(top, size * 2.4);
  return <div style={{ position: 'absolute', left: 30, right: 30, top: y, textAlign: 'center', fontSize: size, fontWeight: 800, lineHeight: 1.15, opacity: s, transform: `translateY(${(1 - s) * 18}px)` }}>{text}</div>;
};

/** Dark caption pill (the reference's lower-third). */
export const Caption: React.FC<{ text: string; at: number; top?: number }> = ({ text, at, top = 840 }) => {
  const s = useSpring(at);
  const y = useSafeTop(top, 60);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y, display: 'flex', justifyContent: 'center', opacity: s }}>
      <div style={{ padding: '10px 22px', borderRadius: 14, background: 'rgba(15,23,42,0.88)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 28, fontWeight: 700, transform: `scale(${0.9 + 0.1 * s})` }}>{text}</div>
    </div>
  );
};

/** Who is on screen: initials, name and role. */
export const Persona: React.FC<{ nombre: string; cargo?: string; at?: number }> = ({ nombre, cargo, at = 0 }) => {
  const s = useSpring(at);
  const y = useSafeTop(214, 50);
  return (
    <div style={{ position: 'absolute', left: 30, top: y, display: 'flex', alignItems: 'center', gap: 12, opacity: s }}>
      <div style={{ width: 46, height: 46, borderRadius: '50%', background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800 }}>{nombre.slice(0, 2).toUpperCase()}</div>
      <div>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{nombre}</div>
        {cargo && <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.6)' }}>{cargo}</div>}
      </div>
    </div>
  );
};

/** Mouse pointer moving along keyframes, with a click ring at `clickAt`. */
export const Cursor: React.FC<{ path: [number, number, number][]; clickAt?: number[] }> = ({ path, clickAt = [] }) => {
  const frame = useCurrentFrame();
  const x = keys(frame, path.map((p) => [p[0], p[1]]));
  const y = keys(frame, path.map((p) => [p[0], p[2]]));
  const last = path[path.length - 1][0];
  const appear = interpolate(frame, [path[0][0], path[0][0] + 4, last + 4, last + 10], [0, 1, 1, 0], clamp);
  const press = clickAt.some((c) => frame >= c && frame < c + 4);
  return (
    <div style={{ position: 'absolute', left: x, top: y, opacity: appear, zIndex: 20 }}>
      {clickAt.map((c) => {
        const r = interpolate(frame, [c, c + 12], [0, 1], clamp);
        return frame >= c && r < 1 ? <div key={c} style={{ position: 'absolute', left: -22, top: -22, width: 44, height: 44, borderRadius: '50%', border: `3px solid ${ACCENT}`, opacity: 1 - r, transform: `scale(${0.4 + r})` }} /> : null;
      })}
      <svg width="26" height="30" viewBox="0 0 26 30" style={{ transform: `scale(${press ? 0.85 : 1})`, transformOrigin: '0 0', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.4))' }}>
        <path d="M2 2 L2 24 L8 18 L12 28 L16 26 L12 17 L21 17 Z" fill="white" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

/** Light browser window, with its url bar. */
export const BrowserLight: React.FC<{ url: string; width: number; children: React.ReactNode }> = ({ url, width, children }) => (
  <div style={{ width, borderRadius: 14, overflow: 'hidden', background: '#f8fafc', boxShadow: '0 30px 80px rgba(0,0,0,0.45)', color: INK }}>
    <div style={{ height: 34, display: 'flex', alignItems: 'center', gap: 7, padding: '0 12px', background: '#0f172a' }}>
      {['#ef4444', '#f59e0b', '#22c55e'].map((c) => <div key={c} style={{ width: 10, height: 10, borderRadius: '50%', background: c }} />)}
      <div style={{ marginLeft: 10, flex: 1, height: 20, borderRadius: 6, background: '#1e293b', color: '#94a3b8', fontSize: 12, lineHeight: '20px', paddingLeft: 10 }}>https://{url}</div>
    </div>
    {children}
  </div>
);

/** Icon tile used in the flow diagrams (rounded cyan square + label). */
export const Tile: React.FC<{ icon: React.ReactNode; label: string; sub?: string; at: number; tone?: string }> = ({ icon, label, sub, at, tone = ACCENT }) => {
  const s = useSpring(at, 12);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, opacity: s, transform: `scale(${0.7 + 0.3 * s})` }}>
      <div style={{ width: 96, height: 96, borderRadius: 22, background: tone, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 12px 30px ${tone}66` }}>{icon}</div>
      <div style={{ fontSize: 22, fontWeight: 800, textAlign: 'center' }}>{label}</div>
      {sub && <div style={{ fontSize: 15, color: '#7dd3fc', marginTop: -6 }}>{sub}</div>}
    </div>
  );
};

export const Arrow: React.FC<{ at: number; length: number; vertical?: boolean }> = ({ at, length, vertical }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [at, at + 10], [0, 1], clamp);
  return (
    <svg width={vertical ? 30 : length} height={vertical ? length : 30} style={{ overflow: 'visible' }}>
      {vertical
        ? <><line x1="15" y1="0" x2="15" y2={(length - 8) * p} stroke="#7dd3fc" strokeWidth="3" />{p > 0.9 && <path d={`M6 ${length - 12} L15 ${length} L24 ${length - 12}`} fill="none" stroke="#7dd3fc" strokeWidth="3" />}</>
        : <><line x1="0" y1="15" x2={(length - 8) * p} y2="15" stroke="#7dd3fc" strokeWidth="3" />{p > 0.9 && <path d={`M${length - 12} 6 L${length} 15 L${length - 12} 24`} fill="none" stroke="#7dd3fc" strokeWidth="3" />}</>}
    </svg>
  );
};

export const Icon = {
  camera: <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h3l2-3h8l2 3h3v12H3z" /><circle cx="12" cy="13" r="4" /></svg>,
  browser: <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 6.5h.01M10 6.5h.01" /></svg>,
  cloud: <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z" /></svg>,
  count: <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8 15l1.5-3.5h5L16 15M8 15h8" /></svg>,
  lock: <svg width="26" height="26" viewBox="0 0 24 24" fill="white"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="white" strokeWidth="2.4" /></svg>,
};
